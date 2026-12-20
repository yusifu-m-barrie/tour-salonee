import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getUserFromRequest, isSameOriginRequest } from "../../../../lib/admin-auth";
import { isAdminAccessRole, isProviderAccessRole, USER_ROLES } from "../../../../lib/access-control";
import { connectToPostgres, isPostgresConfigured } from "../../../../lib/postgres";
import { isUuid } from "../../../../lib/tms-data";

export async function PATCH(request, { params }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  if (!isPostgresConfigured()) return NextResponse.json({ error: "Booking management is unavailable." }, { status: 503 });

  try {
    const user = await getUserFromRequest(request);
    if (!user || user.status !== "active") return NextResponse.json({ error: "Sign in to update a booking." }, { status: 401 });
    const { id } = await params;
    if (!isUuid(id)) return NextResponse.json({ error: "Booking was not found." }, { status: 404 });
    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Choose a booking action." }, { status: 400 });
    }
    const action = body?.status;
    if (!["confirmed", "rejected", "cancelled"].includes(action)) {
      return NextResponse.json({ error: "Choose a valid booking status." }, { status: 400 });
    }

    const pool = await connectToPostgres();
    const client = await pool.connect();
    let result;
    try {
      await client.query("BEGIN");
      const { rows } = await client.query(
        `SELECT id, tourist_id, provider_id, booking_code, status
         FROM bookings WHERE id = $1 FOR UPDATE`,
        [id],
      );
      const booking = rows[0];
      if (!booking) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Booking was not found." }, { status: 404 });
      }

      const providerAction = isProviderAccessRole(user.role)
        && booking.provider_id === user.id
        && ["confirmed", "rejected", "cancelled"].includes(action)
        && ["pending", "confirmed"].includes(booking.status);
      const adminAction = isAdminAccessRole(user.role) && ["confirmed", "rejected"].includes(action);
      const touristAction = user.role === USER_ROLES.tourist
        && booking.tourist_id === user.id
        && action === "cancelled"
        && booking.status === "pending";
      if (!providerAction && !adminAction && !touristAction) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "You cannot make that change to this booking." }, { status: 403 });
      }
      if (!touristAction && ["confirmed", "rejected"].includes(action) && booking.status !== "pending") {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Only pending requests can be confirmed or rejected." }, { status: 409 });
      }

      await client.query(
        "UPDATE bookings SET status = $2, updated_at = NOW() WHERE id = $1",
        [id, action],
      );
      if (["rejected", "cancelled"].includes(action)) {
        await client.query(
          "UPDATE booking_payments SET status = 'void', updated_at = NOW() WHERE booking_id = $1 AND status = 'pending'",
          [id],
        );
      }
      const recipientId = touristAction ? booking.provider_id : booking.tourist_id;
      const title = action === "confirmed" ? "Booking confirmed" : action === "rejected" ? "Booking declined" : "Booking cancelled";
      await client.query(
        `INSERT INTO notifications (id, user_id, title, body, href)
         VALUES ($1, $2, $3, $4, '/workspace')`,
        [randomUUID(), recipientId, title, `Booking ${booking.booking_code} is now ${action}.`],
      );
      await client.query(
        `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, details)
         VALUES ($1, $2, $3, 'booking', $4, $5::jsonb)`,
        [randomUUID(), user.id, `booking.${action}`, id, JSON.stringify({ bookingCode: booking.booking_code })],
      );
      await client.query("COMMIT");
      result = { id: String(id), status: action };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
    return NextResponse.json({ booking: result });
  } catch (error) {
    console.error("Booking update failed:", error.name);
    return NextResponse.json({ error: "Could not update this booking." }, { status: 503 });
  }
}

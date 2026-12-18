import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getUserFromRequest, isSameOriginRequest } from "../../../../lib/admin-auth";
import { USER_ROLES } from "../../../../lib/access-control";
import { connectToPostgres, isPostgresConfigured } from "../../../../lib/postgres";
import { isUuid } from "../../../../lib/tms-data";

export async function PATCH(request, { params }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  if (!isPostgresConfigured()) return NextResponse.json({ error: "Reservation management is unavailable." }, { status: 503 });

  try {
    const user = await getUserFromRequest(request);
    if (!user || user.status !== "active") return NextResponse.json({ error: "Sign in to manage your reservation." }, { status: 401 });
    if (user.role !== USER_ROLES.tourist) return NextResponse.json({ error: "Only travellers can cancel reservations." }, { status: 403 });
    const { id } = await params;
    if (!isUuid(id)) return NextResponse.json({ error: "Reservation was not found." }, { status: 404 });

    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Choose a reservation action." }, { status: 400 });
    }
    if (body?.status !== "cancelled") return NextResponse.json({ error: "Choose a valid reservation status." }, { status: 400 });

    const pool = await connectToPostgres();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query(
        `SELECT id, booking_code, status, reservation_type, check_in, visit_date
         FROM travel_reservations
         WHERE id = $1 AND tourist_id = $2
         FOR UPDATE`,
        [id, user.id],
      );
      const reservation = rows[0];
      if (!reservation) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Reservation was not found." }, { status: 404 });
      }
      if (reservation.status !== "confirmed") {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Only confirmed reservations can be cancelled." }, { status: 409 });
      }
      const reservationDate = reservation.reservation_type === "accommodation" ? reservation.check_in : reservation.visit_date;
      if (reservationDate < new Date().toISOString().slice(0, 10)) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Past reservations cannot be cancelled." }, { status: 409 });
      }

      await client.query(
        "UPDATE travel_reservations SET status = 'cancelled', updated_at = NOW() WHERE id = $1",
        [id],
      );
      await client.query(
        `INSERT INTO notifications (id, user_id, title, body, href)
         VALUES ($1, $2, 'Reservation cancelled', $3, '/workspace')`,
        [randomUUID(), user.id, `Reservation ${reservation.booking_code} was cancelled. No payment was taken.`],
      );
      await client.query(
        `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, details)
         VALUES ($1, $2, 'reservation.cancelled', 'travel_reservation', $3, $4::jsonb)`,
        [randomUUID(), user.id, id, JSON.stringify({ bookingCode: reservation.booking_code })],
      );
      await client.query("COMMIT");
      return NextResponse.json({ reservation: { id: String(id), status: "cancelled" } });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Travel reservation cancellation failed:", error.name);
    return NextResponse.json({ error: "Could not cancel this reservation." }, { status: 503 });
  }
}

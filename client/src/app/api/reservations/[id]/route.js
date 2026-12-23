import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getUserFromRequest, isSameOriginRequest } from "../../../../lib/admin-auth";
import { canDecideReservation, USER_ROLES } from "../../../../lib/access-control";
import { connectToPostgres, isPostgresConfigured } from "../../../../lib/postgres";
import { getHeldRooms, serializeProperty } from "../../../../lib/property-data";
import { roomsLeft } from "../../../../lib/rooms";
import { notifyReservationStaff } from "../../../../lib/staff-notifications";
import { isUuid } from "../../../../lib/tms-data";

export async function PATCH(request, { params }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  if (!isPostgresConfigured()) return NextResponse.json({ error: "Reservation management is unavailable." }, { status: 503 });

  try {
    const user = await getUserFromRequest(request);
    if (!user || user.status !== "active") return NextResponse.json({ error: "Sign in to manage your reservation." }, { status: 401 });
    const { id } = await params;
    if (!isUuid(id)) return NextResponse.json({ error: "Booking was not found." }, { status: 404 });

    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Choose a booking action." }, { status: 400 });
    }
    const action = body?.status;
    const isTraveller = user.role === USER_ROLES.tourist;
    if (!(isTraveller ? ["cancelled"] : ["confirmed", "rejected"]).includes(action)) {
      return NextResponse.json({ error: "You cannot make that change to this booking." }, { status: 403 });
    }
    const note = !isTraveller && typeof body.note === "string" ? body.note.trim() : "";
    if (note.length > 500) return NextResponse.json({ error: "Keep the message to 500 characters or fewer." }, { status: 400 });

    const pool = await connectToPostgres();
    const client = await pool.connect();
    const refuse = async (error, status) => {
      await client.query("ROLLBACK");
      return NextResponse.json({ error }, { status });
    };
    try {
      await client.query("BEGIN");
      const { rows } = await client.query("SELECT * FROM travel_reservations WHERE id = $1 FOR UPDATE", [id]);
      const reservation = rows[0];
      // Locked so that accepting cannot race with a new request for the same rooms.
      const property = reservation?.property_id
        ? (await client.query("SELECT * FROM properties WHERE id = $1 FOR UPDATE", [reservation.property_id])).rows[0]
        : null;
      const allowed = reservation && (isTraveller
        ? reservation.tourist_id === user.id
        : canDecideReservation(user, { type: reservation.reservation_type, managerId: property?.manager_id }));
      if (!allowed) return await refuse("Booking was not found.", 404);

      const startsOn = reservation.check_in || reservation.visit_date;
      const hasPassed = startsOn < new Date().toISOString().slice(0, 10);
      if (isTraveller) {
        if (!["pending", "confirmed"].includes(reservation.status)) return await refuse("This booking is already closed.", 409);
        if (hasPassed) return await refuse("Past bookings cannot be cancelled.", 409);
      } else {
        if (reservation.status !== "pending") return await refuse(`This booking is already ${reservation.status}.`, 409);
        if (action === "confirmed" && hasPassed) return await refuse("The dates have passed, so this booking can only be rejected.", 409);
        if (action === "confirmed" && property) {
          // Room numbers may have been lowered since the request was made.
          const held = (await getHeldRooms(client, property.id, reservation.check_in, reservation.check_out)).filter((stay) => stay.id !== reservation.id);
          const left = roomsLeft(serializeProperty(property), held, reservation.check_in, reservation.check_out);
          const free = reservation.room_type_id ? left.rooms[reservation.room_type_id] ?? 0 : left.total;
          if (free < reservation.units) return await refuse("There are no longer enough rooms of this type for those dates.", 409);
        }
      }

      await client.query(
        `UPDATE travel_reservations
         SET status = $2, updated_at = NOW(),
             decision_note = CASE WHEN $3::boolean THEN decision_note ELSE $4 END,
             decided_by = CASE WHEN $3::boolean THEN decided_by ELSE $5::uuid END,
             decided_at = CASE WHEN $3::boolean THEN decided_at ELSE NOW() END
         WHERE id = $1`,
        [id, action, isTraveller, note, user.id],
      );
      const title = { confirmed: "Booking accepted", rejected: "Booking rejected", cancelled: "Booking cancelled" }[action];
      const summary = {
        confirmed: `Your booking ${reservation.booking_code} was accepted.`,
        rejected: `Your booking ${reservation.booking_code} was not accepted.`,
        cancelled: `Booking ${reservation.booking_code} was cancelled.`,
      }[action];
      await client.query(
        `INSERT INTO notifications (id, user_id, title, body, href)
         VALUES ($1, $2, $3, LEFT($4, 500), '/workspace')`,
        [randomUUID(), reservation.tourist_id, title, note ? `${summary} ${note}` : summary],
      );
      if (isTraveller) {
        await notifyReservationStaff(client, {
          type: reservation.reservation_type,
          managerId: property?.manager_id,
          title: "Booking cancelled",
          body: `${user.name} cancelled booking ${reservation.booking_code}${property ? ` at ${property.name}` : ""}.${reservation.payment_status === "paid" ? " It was already paid, so a refund may be due." : reservation.payment_status === "submitted" ? " A payment was sent and still needs checking." : ""}`,
        });
      }
      await client.query(
        `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, details)
         VALUES ($1, $2, $3, 'travel_reservation', $4, $5::jsonb)`,
        [randomUUID(), user.id, `reservation.${action}`, id, JSON.stringify({ bookingCode: reservation.booking_code })],
      );
      await client.query("COMMIT");
      return NextResponse.json({ reservation: { id: String(id), status: action } });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Travel reservation update failed:", error.name);
    return NextResponse.json({ error: "Could not update this booking." }, { status: 503 });
  }
}

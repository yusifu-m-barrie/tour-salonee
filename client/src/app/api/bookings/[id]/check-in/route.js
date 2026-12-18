import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getUserFromRequest, isSameOriginRequest } from "../../../../../lib/admin-auth";
import { isProviderAccessRole } from "../../../../../lib/access-control";
import { connectToPostgres, isPostgresConfigured } from "../../../../../lib/postgres";
import { isUuid } from "../../../../../lib/tms-data";

export async function POST(request, { params }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  if (!isPostgresConfigured()) return NextResponse.json({ error: "Tour check-in is unavailable." }, { status: 503 });

  try {
    const user = await getUserFromRequest(request);
    if (!user || user.status !== "active" || !isProviderAccessRole(user.role)) {
      return NextResponse.json({ error: "Sign in with an approved provider account." }, { status: 403 });
    }
    const { id } = await params;
    if (!isUuid(id)) return NextResponse.json({ error: "Booking was not found." }, { status: 404 });
    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Provide visitor check-in details." }, { status: 400 });
    }
    const visitDate = typeof body?.visitDate === "string" && body.visitDate
      ? body.visitDate
      : new Date().toISOString().slice(0, 10);
    const visit = new Date(`${visitDate}T00:00:00.000Z`);
    const notes = typeof body?.notes === "string" ? body.notes.trim() : "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(visitDate) || Number.isNaN(visit.getTime()) || visit.toISOString().slice(0, 10) !== visitDate) {
      return NextResponse.json({ error: "Choose a valid visit date." }, { status: 400 });
    }
    if (visitDate > new Date().toISOString().slice(0, 10)) return NextResponse.json({ error: "A future tour cannot be checked in yet." }, { status: 400 });
    if (!["domestic", "international"].includes(body?.visitorOrigin)) return NextResponse.json({ error: "Choose domestic or international visitor status." }, { status: 400 });
    if (notes.length > 500) return NextResponse.json({ error: "Check-in notes must be 500 characters or fewer." }, { status: 400 });

    const pool = await connectToPostgres();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query(
        `SELECT bookings.id, bookings.provider_id, bookings.tourist_id,
                bookings.booking_code, bookings.status, bookings.tour_date,
                tour_packages.destination_id
         FROM bookings
         INNER JOIN tour_packages ON tour_packages.id = bookings.package_id
         WHERE bookings.id = $1
         FOR UPDATE OF bookings`,
        [id],
      );
      const booking = rows[0];
      if (!booking || booking.provider_id !== user.id) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Booking was not found." }, { status: 404 });
      }
      if (booking.status !== "confirmed") {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Only confirmed bookings can be checked in." }, { status: 409 });
      }
      if (visitDate < booking.tour_date) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "The visit date cannot be before the scheduled tour." }, { status: 400 });
      }

      await client.query(
        `INSERT INTO trip_checkins (id, booking_id, destination_id, recorded_by, visitor_origin, visit_date, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [randomUUID(), id, booking.destination_id, user.id, body.visitorOrigin, visitDate, notes],
      );
      await client.query(
        "UPDATE bookings SET status = 'completed', visitor_origin = $2, updated_at = NOW() WHERE id = $1",
        [id, body.visitorOrigin],
      );
      await client.query(
        `INSERT INTO notifications (id, user_id, title, body, href)
         VALUES ($1, $2, 'Tour completed', $3, '/workspace')`,
        [randomUUID(), booking.tourist_id, `Your tour ${booking.booking_code} has been marked complete. You can now leave a review.`],
      );
      await client.query(
        `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, details)
         VALUES ($1, $2, 'tour.checked_in', 'booking', $3, $4::jsonb)`,
        [randomUUID(), user.id, id, JSON.stringify({ visitorOrigin: body.visitorOrigin, visitDate })],
      );
      await client.query("COMMIT");
      return NextResponse.json({ booking: { id: String(id), status: "completed" } });
    } catch (error) {
      await client.query("ROLLBACK");
      if (error?.code === "23505") return NextResponse.json({ error: "A visit has already been recorded for this booking." }, { status: 409 });
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Tour check-in failed:", error.name);
    return NextResponse.json({ error: "Could not record this tour visit." }, { status: 503 });
  }
}

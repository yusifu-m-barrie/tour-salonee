import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getUserFromRequest, isSameOriginRequest } from "../../../../../lib/admin-auth";
import { USER_ROLES } from "../../../../../lib/access-control";
import { connectToPostgres, isPostgresConfigured } from "../../../../../lib/postgres";
import { isUuid, validateReviewInput } from "../../../../../lib/tms-data";

export async function POST(request, { params }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  if (!isPostgresConfigured()) return NextResponse.json({ error: "Reviews are unavailable." }, { status: 503 });
  try {
    const user = await getUserFromRequest(request);
    if (!user || user.status !== "active" || user.role !== USER_ROLES.tourist) {
      return NextResponse.json({ error: "Sign in with a tourist account to review a tour." }, { status: 403 });
    }
    const { id } = await params;
    if (!isUuid(id)) return NextResponse.json({ error: "Booking was not found." }, { status: 404 });
    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Provide a rating and review." }, { status: 400 });
    }
    const { data, error } = validateReviewInput(body);
    if (error) return NextResponse.json({ error }, { status: 400 });

    const pool = await connectToPostgres();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query(
        `SELECT id, tourist_id, provider_id, booking_code, status
         FROM bookings WHERE id = $1 FOR UPDATE`,
        [id],
      );
      const booking = rows[0];
      if (!booking || booking.tourist_id !== user.id) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Booking was not found." }, { status: 404 });
      }
      if (booking.status !== "completed") {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "You can review a tour after the provider records your visit." }, { status: 409 });
      }

      const { rows: reviewRows } = await client.query(
        `INSERT INTO booking_reviews (id, booking_id, tourist_id, provider_id, rating, comment)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, rating, comment, created_at`,
        [randomUUID(), id, user.id, booking.provider_id, data.rating, data.comment],
      );
      await client.query(
        `INSERT INTO notifications (id, user_id, title, body, href)
         VALUES ($1, $2, 'New customer review', $3, '/workspace')`,
        [randomUUID(), booking.provider_id, `${user.name} left a ${data.rating}-star review for booking ${booking.booking_code}.`],
      );
      await client.query(
        `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, details)
         VALUES ($1, $2, 'review.created', 'booking_review', $3, $4::jsonb)`,
        [randomUUID(), user.id, reviewRows[0].id, JSON.stringify({ bookingCode: booking.booking_code, rating: data.rating })],
      );
      await client.query("COMMIT");
      return NextResponse.json({ review: { ...reviewRows[0], id: String(reviewRows[0].id) } }, { status: 201 });
    } catch (error) {
      await client.query("ROLLBACK");
      if (error?.code === "23505") return NextResponse.json({ error: "You have already reviewed this completed tour." }, { status: 409 });
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Booking review creation failed:", error.name);
    return NextResponse.json({ error: "Could not save your review." }, { status: 503 });
  }
}

import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getUserFromRequest, isSameOriginRequest } from "../../../../../lib/admin-auth";
import { isProviderAccessRole } from "../../../../../lib/access-control";
import { connectToPostgres, isPostgresConfigured } from "../../../../../lib/postgres";
import { isUuid, validatePaymentInput } from "../../../../../lib/tms-data";

export async function PATCH(request, { params }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  if (!isPostgresConfigured()) return NextResponse.json({ error: "Payment ledger is unavailable." }, { status: 503 });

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
      return NextResponse.json({ error: "Provide payment ledger details." }, { status: 400 });
    }
    const { data, error } = validatePaymentInput(body);
    if (error) return NextResponse.json({ error }, { status: 400 });

    const pool = await connectToPostgres();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query(
        `SELECT bookings.id, bookings.provider_id, bookings.tourist_id,
                bookings.booking_code, bookings.status AS booking_status,
                booking_payments.id AS payment_id, booking_payments.status AS payment_status
         FROM bookings
         INNER JOIN booking_payments ON booking_payments.booking_id = bookings.id
         WHERE bookings.id = $1
         FOR UPDATE OF bookings, booking_payments`,
        [id],
      );
      const booking = rows[0];
      if (!booking || booking.provider_id !== user.id) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Booking was not found." }, { status: 404 });
      }
      if (!["confirmed", "completed"].includes(booking.booking_status)) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Payments can only be recorded for confirmed or completed bookings." }, { status: 409 });
      }
      const validTransition = data.status === "paid"
        ? booking.payment_status === "pending"
        : booking.payment_status === "paid";
      if (!validTransition) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: data.status === "paid" ? "This payment is not awaiting collection." : "Only paid bookings can be marked refunded." }, { status: 409 });
      }

      await client.query(
        `UPDATE booking_payments
         SET status = $2, method = $3, reference = $4, recorded_by = $5,
             recorded_at = NOW(), updated_at = NOW()
         WHERE id = $1`,
        [booking.payment_id, data.status, data.method, data.reference, user.id],
      );
      await client.query(
        `INSERT INTO notifications (id, user_id, title, body, href)
         VALUES ($1, $2, $3, $4, '/workspace')`,
        [
          randomUUID(),
          booking.tourist_id,
          data.status === "paid" ? "Payment recorded" : "Payment refunded",
          `A payment for booking ${booking.booking_code} was marked ${data.status}.`,
        ],
      );
      await client.query(
        `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, details)
         VALUES ($1, $2, $3, 'booking_payment', $4, $5::jsonb)`,
        [randomUUID(), user.id, `payment.${data.status}`, booking.payment_id, JSON.stringify({ bookingCode: booking.booking_code, method: data.method, reference: data.reference })],
      );
      await client.query("COMMIT");
      return NextResponse.json({ payment: { id: String(booking.payment_id), status: data.status } });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Payment ledger update failed:", error.name);
    return NextResponse.json({ error: "Could not update the payment ledger." }, { status: 503 });
  }
}

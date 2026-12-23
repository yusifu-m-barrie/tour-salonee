import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getUserFromRequest, isSameOriginRequest } from "../../../../../lib/admin-auth";
import { canDecideReservation, USER_ROLES } from "../../../../../lib/access-control";
import { connectToPostgres, isPostgresConfigured } from "../../../../../lib/postgres";
import { imageFormat } from "../../../../../lib/property-images";
import { notifyReservationStaff } from "../../../../../lib/staff-notifications";
import { MAX_PROOF_BYTES, STAY_PAYMENT_METHODS, validateStayPayment, validateSubmittedPayment } from "../../../../../lib/stay-payments";
import { isUuid } from "../../../../../lib/tms-data";

const DUPLICATE_ID = "This transaction ID is already used for another booking. Check the ID and try again.";

/** A traveller sends the transaction ID and a picture of it. The hotel then confirms or declines it. */
export async function POST(request, { params }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  if (!isPostgresConfigured()) return NextResponse.json({ error: "Payments are unavailable." }, { status: 503 });
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (!Number.isSafeInteger(contentLength) || contentLength <= 0) {
    return NextResponse.json({ error: "The upload must include its content length." }, { status: 411 });
  }
  if (contentLength > MAX_PROOF_BYTES + 100 * 1024) {
    return NextResponse.json({ error: "The picture must be smaller than 5 MB." }, { status: 413 });
  }

  try {
    const user = await getUserFromRequest(request);
    if (!user || user.status !== "active") return NextResponse.json({ error: "Sign in to send a proof of payment." }, { status: 401 });
    if (user.role !== USER_ROLES.tourist) return NextResponse.json({ error: "Only the traveller can send a proof of payment." }, { status: 403 });
    const { id } = await params;
    if (!isUuid(id)) return NextResponse.json({ error: "Booking was not found." }, { status: 404 });

    let form;
    try {
      form = await request.formData();
    } catch {
      return NextResponse.json({ error: "Provide the payment details." }, { status: 400 });
    }
    const { data, error } = validateSubmittedPayment({ method: form.get("method"), reference: form.get("reference") });
    if (error) return NextResponse.json({ error }, { status: 400 });
    const file = form.get("proof");
    if (typeof file?.arrayBuffer !== "function" || !file.size) {
      return NextResponse.json({ error: "Add a picture showing the transaction ID." }, { status: 400 });
    }
    if (file.size > MAX_PROOF_BYTES) return NextResponse.json({ error: "The picture must be smaller than 5 MB." }, { status: 413 });
    const image = Buffer.from(await file.arrayBuffer());
    const format = imageFormat(image);
    if (!format) return NextResponse.json({ error: "The picture must be a JPEG, PNG or WebP image." }, { status: 415 });

    const pool = await connectToPostgres();
    const client = await pool.connect();
    const refuse = async (message, status) => {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: message }, { status });
    };
    try {
      await client.query("BEGIN");
      const { rows } = await client.query(
        `SELECT reservations.*, properties.manager_id, properties.name AS property_name
         FROM travel_reservations AS reservations
         INNER JOIN properties ON properties.id = reservations.property_id
         WHERE reservations.id = $1 AND reservations.tourist_id = $2
         FOR UPDATE OF reservations`,
        [id, user.id],
      );
      const stay = rows[0];
      if (!stay) return await refuse("Booking was not found.", 404);
      if (stay.status !== "confirmed" || stay.is_test) return await refuse("You can send a payment once the hotel has accepted the booking.", 409);
      if (stay.payment_status === "submitted") return await refuse("The hotel is already checking your payment.", 409);
      if (stay.payment_status !== "not_charged") return await refuse("A payment is already recorded for this booking.", 409);

      await client.query(
        `UPDATE travel_reservations
         SET payment_status = 'submitted', payment_method = $2, payment_reference = $3,
             payment_note = '', updated_at = NOW()
         WHERE id = $1`,
        [id, data.method, data.reference],
      );
      await client.query(
        `INSERT INTO payment_proofs (reservation_id, mime_type, image) VALUES ($1, $2, $3)
         ON CONFLICT (reservation_id) DO UPDATE
         SET mime_type = EXCLUDED.mime_type, image = EXCLUDED.image, created_at = NOW()`,
        [id, format.mimeType, image],
      );
      await notifyReservationStaff(client, {
        type: stay.reservation_type,
        managerId: stay.manager_id,
        title: "Payment to check",
        body: `${user.name} sent proof of payment by ${STAY_PAYMENT_METHODS[data.method]} for booking ${stay.booking_code} at ${stay.property_name}. Transaction ID: ${data.reference}.`,
      });
      await client.query(
        `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, details)
         VALUES ($1, $2, 'payment.submitted', 'travel_reservation', $3, $4::jsonb)`,
        [randomUUID(), user.id, id, JSON.stringify({ bookingCode: stay.booking_code, method: data.method, reference: data.reference })],
      );
      await client.query("COMMIT");
      return NextResponse.json({ payment: { id, status: "submitted" } }, { status: 201 });
    } catch (transactionError) {
      await client.query("ROLLBACK");
      throw transactionError;
    } finally {
      client.release();
    }
  } catch (error) {
    if (error?.code === "23505") return NextResponse.json({ error: DUPLICATE_ID }, { status: 409 });
    console.error("Payment proof upload failed:", error.name);
    return NextResponse.json({ error: "Could not send your proof of payment." }, { status: 503 });
  }
}

/** Hotel staff record a payment, confirm or decline a proof, or record a refund. */
export async function PATCH(request, { params }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  if (!isPostgresConfigured()) return NextResponse.json({ error: "Payments are unavailable." }, { status: 503 });

  try {
    const user = await getUserFromRequest(request);
    if (!user || user.status !== "active") return NextResponse.json({ error: "Sign in to record a payment." }, { status: 401 });
    const { id } = await params;
    if (!isUuid(id)) return NextResponse.json({ error: "Booking was not found." }, { status: 404 });
    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Provide the payment details." }, { status: 400 });
    }
    const { data, error } = validateStayPayment(body);
    if (error) return NextResponse.json({ error }, { status: 400 });

    const pool = await connectToPostgres();
    const client = await pool.connect();
    const refuse = async (message, status) => {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: message }, { status });
    };
    try {
      await client.query("BEGIN");
      const { rows } = await client.query(
        `SELECT reservations.*, properties.manager_id, properties.name AS property_name
         FROM travel_reservations AS reservations
         INNER JOIN properties ON properties.id = reservations.property_id
         WHERE reservations.id = $1
         FOR UPDATE OF reservations`,
        [id],
      );
      const stay = rows[0];
      if (!stay || !canDecideReservation(user, { type: stay.reservation_type, managerId: stay.manager_id })) {
        return await refuse("Booking was not found.", 404);
      }

      if (data.status === "paid") {
        if (stay.payment_status === "submitted") return await refuse("The traveller has sent a payment. Confirm or reject it first.", 409);
        if (stay.payment_status !== "not_charged") return await refuse("A payment is already recorded for this booking.", 409);
        if (stay.status !== "confirmed" || stay.is_test) return await refuse("Accept the booking before recording its payment.", 409);
        await client.query(
          `UPDATE travel_reservations
           SET payment_status = 'paid', payment_method = $2, payment_reference = $3,
               payment_recorded_by = $4, paid_at = NOW(), payment_note = '', updated_at = NOW()
           WHERE id = $1`,
          [id, data.method, data.reference, user.id],
        );
        // Any picture left from a rejected proof does not belong to this payment.
        await client.query("DELETE FROM payment_proofs WHERE reservation_id = $1", [id]);
      } else if (data.status === "confirmed" || data.status === "declined") {
        // Allowed after a cancellation too: the money may have arrived and need refunding.
        if (stay.payment_status !== "submitted") return await refuse("There is no payment waiting to be checked.", 409);
        // The traveller may have sent a different payment since this page was opened.
        if (body.reference !== stay.payment_reference) return await refuse("This payment has changed. Reload the page and check it again.", 409);
        if (data.status === "confirmed") {
          await client.query(
            `UPDATE travel_reservations
             SET payment_status = 'paid', payment_recorded_by = $2, paid_at = NOW(), updated_at = NOW()
             WHERE id = $1`,
            [id, user.id],
          );
        } else {
          // Clearing the ID lets it be sent again, here or for the booking it belongs to.
          await client.query(
            `UPDATE travel_reservations
             SET payment_status = 'not_charged', payment_method = '', payment_reference = '',
                 payment_note = $2, updated_at = NOW()
             WHERE id = $1`,
            [id, data.note],
          );
        }
      } else {
        if (stay.payment_status !== "paid") return await refuse("Only a paid booking can be marked as refunded.", 409);
        // The original method and transaction ID stay on record.
        await client.query(
          "UPDATE travel_reservations SET payment_status = 'refunded', updated_at = NOW() WHERE id = $1",
          [id],
        );
      }

      const method = STAY_PAYMENT_METHODS[data.method || stay.payment_method];
      const reference = data.reference ?? stay.payment_reference;
      const isPaid = data.status === "paid" || data.status === "confirmed";
      const amount = `${stay.currency} ${Number(stay.total_amount).toLocaleString("en")}`;
      await client.query(
        `INSERT INTO notifications (id, user_id, title, body, href)
         VALUES ($1, $2, $3, LEFT($4, 500), '/workspace')`,
        [
          randomUUID(),
          stay.tourist_id,
          isPaid ? "Payment received" : data.status === "declined" ? "Payment not confirmed" : "Payment refunded",
          isPaid
            ? `${stay.property_name} received ${amount} by ${method} for booking ${stay.booking_code}.${reference ? ` Reference: ${reference}.` : ""}`
            : data.status === "declined"
              ? `${stay.property_name} could not confirm your payment for booking ${stay.booking_code}: ${data.note}`
              : `${stay.property_name} recorded a refund of ${amount} for booking ${stay.booking_code}.`,
        ],
      );
      await client.query(
        `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, details)
         VALUES ($1, $2, $3, 'travel_reservation', $4, $5::jsonb)`,
        [randomUUID(), user.id, `payment.${data.status}`, id, JSON.stringify({ bookingCode: stay.booking_code, method, reference, amount, note: data.note })],
      );
      await client.query("COMMIT");
      return NextResponse.json({ payment: { id, status: data.status } });
    } catch (transactionError) {
      await client.query("ROLLBACK");
      throw transactionError;
    } finally {
      client.release();
    }
  } catch (error) {
    if (error?.code === "23505") {
      return NextResponse.json({ error: DUPLICATE_ID }, { status: 409 });
    }
    console.error("Stay payment update failed:", error.name);
    return NextResponse.json({ error: "Could not record this payment." }, { status: 503 });
  }
}

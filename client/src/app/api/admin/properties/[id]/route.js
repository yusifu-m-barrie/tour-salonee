import { NextResponse } from "next/server";
import { getAdminFromRequest, isSameOriginRequest } from "../../../../../lib/admin-auth";
import { recordPaymentNumberChange } from "../../../../../lib/payment-number-history";
import { connectToPostgres, isPostgresConfigured } from "../../../../../lib/postgres";
import { serializeAdminProperty, validatePropertyInput } from "../../../../../lib/property-data";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function PATCH(request, { params }) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  }
  if (!isPostgresConfigured()) {
    return NextResponse.json({ error: "Admin database is not configured." }, { status: 503 });
  }

  try {
    const admin = await getAdminFromRequest(request);
    if (!admin) return NextResponse.json({ error: "Sign in to update properties." }, { status: 401 });
    const { id } = await params;
    if (!uuidPattern.test(id)) return NextResponse.json({ error: "Property was not found." }, { status: 404 });

    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "The property form contains invalid data." }, { status: 400 });
    }

    const { data, error } = validatePropertyInput(body);
    if (error) return NextResponse.json({ error }, { status: 400 });
    const pool = await connectToPostgres();
    if (data.managerId && !(await pool.query(
      "SELECT 1 FROM users WHERE id = $1 AND role = 'accommodation_manager' AND status = 'active'", [data.managerId],
    )).rowCount) {
      return NextResponse.json({ error: "The hotel admin must be an active accommodation manager." }, { status: 400 });
    }
    const client = await pool.connect();
    let property;
    try {
      await client.query("BEGIN");
      const before = (await client.query("SELECT * FROM properties WHERE id = $1 FOR UPDATE", [id])).rows[0];
      const { rows } = await client.query(
        `UPDATE properties SET
          slug = $2, name = $3, location = $4, city = $5, category = $6,
          description = $7, price = $8, currency = $9, rating = $10, reviews = $11,
          images = $12::jsonb, amenities = $13::jsonb, max_guests = $14,
          inventory_units = $15, check_in_from = $16, check_out_by = $17, cancellation_policy = $18,
          featured = $19, status = $20,
          room_types = $21::jsonb, manager_id = $22,
          orange_money_number = $23, afrimoney_number = $24, updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [
          id,
          data.slug,
          data.name,
          data.location,
          data.city,
          data.category,
          data.description,
          data.price,
          data.currency,
          data.rating,
          data.reviews,
          JSON.stringify(data.images),
          JSON.stringify(data.amenities),
          data.maxGuests,
          data.inventoryUnits,
          data.checkInFrom,
          data.checkOutBy,
          data.cancellationPolicy,
          data.featured,
          data.status,
          JSON.stringify(data.roomTypes),
          data.managerId,
          data.orangeMoneyNumber,
          data.afrimoneyNumber,
        ],
      );
      property = rows[0];
      if (property) await recordPaymentNumberChange(client, { actor: admin, before, after: property });
      await client.query("COMMIT");
    } catch (transactionError) {
      await client.query("ROLLBACK");
      throw transactionError;
    } finally {
      client.release();
    }
    if (!property) return NextResponse.json({ error: "Property was not found." }, { status: 404 });
    return NextResponse.json({ property: serializeAdminProperty(property) });
  } catch (error) {
    if (error?.code === "23505") {
      return NextResponse.json({ error: "That property URL is already in use." }, { status: 409 });
    }
    console.error("Admin property update failed:", error.name);
    return NextResponse.json({ error: "Could not update this property." }, { status: 503 });
  }
}

export async function DELETE(request, { params }) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  }
  if (!isPostgresConfigured()) {
    return NextResponse.json({ error: "Admin database is not configured." }, { status: 503 });
  }

  try {
    const admin = await getAdminFromRequest(request);
    if (!admin) return NextResponse.json({ error: "Sign in to delete properties." }, { status: 401 });
    const { id } = await params;
    if (!uuidPattern.test(id)) return NextResponse.json({ error: "Property was not found." }, { status: 404 });

    const pool = await connectToPostgres();
    const { rowCount } = await pool.query("DELETE FROM properties WHERE id = $1", [id]);
    if (!rowCount) return NextResponse.json({ error: "Property was not found." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (["23001", "23503"].includes(error?.code)) {
      return NextResponse.json({ error: "This property has bookings, so it cannot be deleted. Set it to draft to hide it." }, { status: 409 });
    }
    console.error("Admin property deletion failed:", error.name);
    return NextResponse.json({ error: "Could not delete this property." }, { status: 503 });
  }
}

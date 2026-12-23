import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminFromRequest, isSameOriginRequest } from "../../../../lib/admin-auth";
import { recordPaymentNumberChange } from "../../../../lib/payment-number-history";
import { connectToPostgres, isPostgresConfigured } from "../../../../lib/postgres";
import { serializeAdminProperty, validatePropertyInput } from "../../../../lib/property-data";

export async function GET(request) {
  if (!isPostgresConfigured()) {
    return NextResponse.json({ error: "Admin database is not configured." }, { status: 503 });
  }

  try {
    const admin = await getAdminFromRequest(request);
    if (!admin) return NextResponse.json({ error: "Sign in to manage properties." }, { status: 401 });
    const pool = await connectToPostgres();
    const { rows } = await pool.query("SELECT * FROM properties ORDER BY updated_at DESC");
    return NextResponse.json({ properties: rows.map(serializeAdminProperty) });
  } catch (error) {
    console.error("Admin property list failed:", error.name);
    return NextResponse.json({ error: "Could not load properties from the database." }, { status: 503 });
  }
}

export async function POST(request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  }
  if (!isPostgresConfigured()) {
    return NextResponse.json({ error: "Admin database is not configured." }, { status: 503 });
  }

  try {
    const admin = await getAdminFromRequest(request);
    if (!admin) return NextResponse.json({ error: "Sign in to create properties." }, { status: 401 });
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
      const { rows } = await client.query(
        `INSERT INTO properties (
          id, slug, name, location, city, category, description, price, currency,
          rating, reviews, images, amenities, max_guests, inventory_units, check_in_from,
          check_out_by, cancellation_policy, featured, status,
          room_types, manager_id, orange_money_number, afrimoney_number
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb,
          $13::jsonb, $14, $15, $16, $17, $18, $19, $20,
          $21::jsonb, $22, $23, $24
        ) RETURNING *`,
        [
          randomUUID(),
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
      await recordPaymentNumberChange(client, { actor: admin, before: null, after: property });
      await client.query("COMMIT");
    } catch (transactionError) {
      await client.query("ROLLBACK");
      throw transactionError;
    } finally {
      client.release();
    }
    return NextResponse.json({ property: serializeAdminProperty(property) }, { status: 201 });
  } catch (error) {
    if (error?.code === "23505") {
      return NextResponse.json({ error: "That property URL is already in use." }, { status: 409 });
    }
    console.error("Admin property creation failed:", error.name);
    return NextResponse.json({ error: "Could not save this property." }, { status: 503 });
  }
}

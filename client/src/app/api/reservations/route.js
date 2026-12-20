import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getUserFromRequest, isSameOriginRequest } from "../../../lib/admin-auth";
import { USER_ROLES } from "../../../lib/access-control";
import { connectToPostgres, isPostgresConfigured } from "../../../lib/postgres";
import { nightsBetween, stayTotal, validateTravelReservationInput } from "../../../lib/travel-reservations";

export async function GET(request) {
  if (!isPostgresConfigured()) return NextResponse.json({ error: "Reservations are unavailable until PostgreSQL is configured." }, { status: 503 });

  try {
    const user = await getUserFromRequest(request);
    if (!user || user.status !== "active") return NextResponse.json({ error: "Sign in to view your reservations." }, { status: 401 });
    if (user.role !== USER_ROLES.tourist) return NextResponse.json({ error: "Only traveller accounts can view reservations." }, { status: 403 });

    const pool = await connectToPostgres();
    const { rows } = await pool.query(
      `SELECT reservations.*, properties.name AS property_name,
              destinations.name AS destination_name, destinations.district AS destination_district
       FROM travel_reservations AS reservations
       LEFT JOIN properties ON properties.id = reservations.property_id
       LEFT JOIN destinations ON destinations.id = reservations.destination_id
       WHERE reservations.tourist_id = $1
       ORDER BY reservations.created_at DESC
       LIMIT 100`,
      [user.id],
    );
    return NextResponse.json({
      reservations: rows.map((row) => ({
        id: String(row.id),
        code: row.booking_code,
        type: row.reservation_type,
        propertyName: row.property_name,
        destinationName: row.destination_name,
        destinationDistrict: row.destination_district,
        checkIn: row.check_in,
        checkOut: row.check_out,
        visitDate: row.visit_date,
        guests: Number(row.guests),
        units: Number(row.units),
        nights: row.check_in && row.check_out ? nightsBetween(row.check_in, row.check_out) : 0,
        totalAmount: Number(row.total_amount),
        currency: row.currency,
        status: row.status,
        paymentStatus: row.payment_status,
        isTest: row.is_test,
        createdAt: row.created_at,
      })),
    });
  } catch (error) {
    console.error("Travel reservation list failed:", error.name);
    return NextResponse.json({ error: "Could not load your reservations." }, { status: 503 });
  }
}

export async function POST(request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  if (!isPostgresConfigured()) return NextResponse.json({ error: "Reservations are unavailable until PostgreSQL is configured." }, { status: 503 });

  try {
    const user = await getUserFromRequest(request);
    if (!user || user.status !== "active") return NextResponse.json({ error: "Sign in with a traveller account to book." }, { status: 401 });
    if (user.role !== USER_ROLES.tourist) return NextResponse.json({ error: "Only traveller accounts can book stays or destination visits." }, { status: 403 });

    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "The reservation form contains invalid data." }, { status: 400 });
    }
    const { data, error } = validateTravelReservationInput(body);
    if (error) return NextResponse.json({ error }, { status: 400 });

    const pool = await connectToPostgres();
    const client = await pool.connect();
    let reservation;
    try {
      await client.query("BEGIN");
      let property = null;
      let destination = null;
      let checkIn = null;
      let checkOut = null;
      let visitDate = null;
      let nightlyRate = 0;
      let totalAmount = 0;
      let currency = "SLE";
      let reservationName = "";

      if (data.type === "accommodation") {
        const { rows } = await client.query(
          `SELECT id, name, price, currency, max_guests, inventory_units
           FROM properties
           WHERE slug = $1 AND status = 'published'
           FOR UPDATE`,
          [data.propertySlug],
        );
        property = rows[0];
        if (!property) {
          await client.query("ROLLBACK");
          return NextResponse.json({ error: "This accommodation is not currently available to book." }, { status: 404 });
        }
        if (!(Number(property.price) > 0)) {
          await client.query("ROLLBACK");
          return NextResponse.json({ error: "This property has no confirmed rate yet, so it cannot be reserved online." }, { status: 409 });
        }
        if (data.units > property.inventory_units) {
          await client.query("ROLLBACK");
          return NextResponse.json({ error: `This property has up to ${property.inventory_units} room(s) or unit(s) available per reservation.` }, { status: 400 });
        }
        if (property.max_guests && data.guests > property.max_guests * data.units) {
          await client.query("ROLLBACK");
          return NextResponse.json({ error: `This reservation allows up to ${property.max_guests * data.units} guest(s).` }, { status: 400 });
        }

        const conflicts = await client.query(
          `SELECT COALESCE(SUM(units), 0)::int AS reserved_units
           FROM travel_reservations
           WHERE property_id = $1 AND status = 'confirmed'
             AND check_in < $3::date AND check_out > $2::date
           `,
          [property.id, data.checkIn, data.checkOut],
        );
        if (conflicts.rows[0].reserved_units + data.units > property.inventory_units) {
          await client.query("ROLLBACK");
          return NextResponse.json({ error: "Those dates are already reserved. Please choose different dates." }, { status: 409 });
        }
        checkIn = data.checkIn;
        checkOut = data.checkOut;
        nightlyRate = Number(property.price);
        totalAmount = stayTotal(nightlyRate, data.nights, data.units);
        currency = property.currency;
        reservationName = property.name;
      } else {
        const { rows } = await client.query(
          `SELECT id, name, district
           FROM destinations
           WHERE id = $1 AND status = 'published'
           FOR UPDATE`,
          [data.destinationId],
        );
        destination = rows[0];
        if (!destination) {
          await client.query("ROLLBACK");
          return NextResponse.json({ error: "This destination is not currently available to book." }, { status: 404 });
        }
        visitDate = data.visitDate;
        reservationName = destination.name;
      }

      const reservationId = randomUUID();
      const bookingCode = `TS-${reservationId.replace(/-/g, "").slice(0, 12).toUpperCase()}`;
      const { rows } = await client.query(
        `INSERT INTO travel_reservations (
          id, booking_code, tourist_id, reservation_type, property_id, destination_id,
          check_in, check_out, visit_date, guests, units, nightly_rate, total_amount, currency,
          status, payment_status, is_test, special_requests
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14,
          'confirmed', 'not_charged', TRUE, $15
        )
        RETURNING id, booking_code, reservation_type, check_in, check_out, visit_date,
                  guests, total_amount, currency, status, payment_status, is_test, created_at`,
        [
          reservationId, bookingCode, user.id, data.type,
          property?.id || null, destination?.id || null, checkIn, checkOut, visitDate,
          data.guests, data.units, nightlyRate, totalAmount, currency, data.specialRequests,
        ],
      );
      await client.query(
        `INSERT INTO notifications (id, user_id, title, body, href)
         VALUES ($1, $2, 'Test reservation confirmed', $3, '/workspace')`,
        [randomUUID(), user.id, `${reservationName} is reserved in test mode. No payment was taken.`],
      );
      await client.query(
        `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, details)
         VALUES ($1, $2, 'reservation.test_confirmed', 'travel_reservation', $3, $4::jsonb)`,
        [randomUUID(), user.id, reservationId, JSON.stringify({ bookingCode, type: data.type })],
      );
      await client.query("COMMIT");
      const record = rows[0];
      reservation = {
        id: String(record.id),
        code: record.booking_code,
        type: record.reservation_type,
        name: reservationName,
        checkIn: record.check_in,
        checkOut: record.check_out,
        visitDate: record.visit_date,
        guests: Number(record.guests),
        units: Number(record.units),
        nights: data.type === "accommodation" ? data.nights : 0,
        totalAmount: Number(record.total_amount),
        currency: record.currency,
        status: record.status,
        paymentStatus: record.payment_status,
        isTest: record.is_test,
      };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }

    return NextResponse.json({ reservation }, { status: 201 });
  } catch (error) {
    console.error("Travel reservation creation failed:", error.name);
    return NextResponse.json({ error: "Could not confirm this reservation." }, { status: 503 });
  }
}

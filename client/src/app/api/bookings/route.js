import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getUserFromRequest, isSameOriginRequest } from "../../../lib/admin-auth";
import { isAuthorityAccessRole, isProviderAccessRole, USER_ROLES } from "../../../lib/access-control";
import { connectToPostgres, isPostgresConfigured } from "../../../lib/postgres";
import { isUuid, validateBookingInput } from "../../../lib/tms-data";

export async function GET(request) {
  if (!isPostgresConfigured()) return NextResponse.json({ error: "Bookings are unavailable until PostgreSQL is configured." }, { status: 503 });
  try {
    const user = await getUserFromRequest(request);
    if (!user || user.status !== "active") return NextResponse.json({ error: "Sign in to view bookings." }, { status: 401 });
    const pool = await connectToPostgres();

    let rows;
    if (user.role === USER_ROLES.tourist) {
      ({ rows } = await pool.query(
        `SELECT bookings.*, tour_packages.title AS package_title,
                destinations.name AS destination_name, users.name AS other_party_name
         FROM bookings
         INNER JOIN tour_packages ON tour_packages.id = bookings.package_id
         INNER JOIN destinations ON destinations.id = tour_packages.destination_id
         INNER JOIN users ON users.id = bookings.provider_id
         WHERE bookings.tourist_id = $1
         ORDER BY bookings.tour_date DESC, bookings.created_at DESC LIMIT 100`,
        [user.id],
      ));
    } else if (isProviderAccessRole(user.role)) {
      ({ rows } = await pool.query(
        `SELECT bookings.*, tour_packages.title AS package_title,
                destinations.name AS destination_name, users.name AS other_party_name
         FROM bookings
         INNER JOIN tour_packages ON tour_packages.id = bookings.package_id
         INNER JOIN destinations ON destinations.id = tour_packages.destination_id
         INNER JOIN users ON users.id = bookings.tourist_id
         WHERE bookings.provider_id = $1
         ORDER BY bookings.tour_date ASC, bookings.created_at DESC LIMIT 100`,
        [user.id],
      ));
    } else if (isAuthorityAccessRole(user.role)) {
      ({ rows } = await pool.query(
        `SELECT bookings.*, tour_packages.title AS package_title,
                destinations.name AS destination_name, users.name AS other_party_name
         FROM bookings
         INNER JOIN tour_packages ON tour_packages.id = bookings.package_id
         INNER JOIN destinations ON destinations.id = tour_packages.destination_id
         INNER JOIN users ON users.id = bookings.tourist_id
         ORDER BY bookings.created_at DESC LIMIT 100`,
      ));
    } else {
      return NextResponse.json({ error: "You cannot view bookings." }, { status: 403 });
    }

    return NextResponse.json({
      bookings: rows.map((row) => ({
        id: String(row.id),
        code: row.booking_code,
        touristId: String(row.tourist_id),
        providerId: String(row.provider_id),
        packageId: String(row.package_id),
        packageTitle: row.package_title,
        destinationName: row.destination_name,
        otherPartyName: row.other_party_name,
        tourDate: row.tour_date,
        participants: Number(row.participants),
        visitorOrigin: row.visitor_origin,
        totalAmount: Number(row.total_amount),
        currency: row.currency,
        status: row.status,
        specialRequests: row.special_requests,
        createdAt: row.created_at,
      })),
    });
  } catch (error) {
    console.error("Booking list failed:", error.name);
    return NextResponse.json({ error: "Could not load bookings." }, { status: 503 });
  }
}

export async function POST(request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  if (!isPostgresConfigured()) return NextResponse.json({ error: "Bookings are unavailable until PostgreSQL is configured." }, { status: 503 });

  try {
    const user = await getUserFromRequest(request);
    if (!user || user.status !== "active" || user.role !== USER_ROLES.tourist) {
      return NextResponse.json({ error: "Sign in with an active tourist account to book a tour." }, { status: 403 });
    }
    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "The booking form contains invalid data." }, { status: 400 });
    }
    const { data, error } = validateBookingInput(body);
    if (error) return NextResponse.json({ error }, { status: 400 });

    const pool = await connectToPostgres();
    const client = await pool.connect();
    let booking;
    try {
      await client.query("BEGIN");
      const { rows: packageRows } = await client.query(
        `SELECT packages.id, packages.provider_id, packages.price, packages.currency,
                packages.max_group_size, users.status AS provider_status
         FROM tour_packages AS packages
         INNER JOIN destinations ON destinations.id = packages.destination_id
         INNER JOIN users ON users.id = packages.provider_id
         WHERE packages.id = $1
           AND packages.status = 'published'
           AND destinations.status = 'published'
           AND users.status = 'active'
         FOR UPDATE OF packages`,
        [data.packageId],
      );
      const tourPackage = packageRows[0];
      if (!tourPackage) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "This tour package is not available for booking." }, { status: 404 });
      }
      if (data.participants > tourPackage.max_group_size) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: `This package allows up to ${tourPackage.max_group_size} travellers per booking.` }, { status: 400 });
      }

      const { rows: capacityRows } = await client.query(
        `SELECT COALESCE(SUM(participants), 0)::int AS reserved
         FROM bookings
         WHERE package_id = $1 AND tour_date = $2
           AND status IN ('pending', 'confirmed', 'completed')`,
        [data.packageId, data.tourDate],
      );
      if (capacityRows[0].reserved + data.participants > tourPackage.max_group_size) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "There are not enough remaining places for this date." }, { status: 409 });
      }

      const bookingId = randomUUID();
      const bookingCode = `TS-${bookingId.replace(/-/g, "").slice(0, 12).toUpperCase()}`;
      const totalAmount = Number(tourPackage.price) * data.participants;
      const { rows } = await client.query(
        `INSERT INTO bookings (
          id, booking_code, tourist_id, provider_id, package_id, tour_date,
          participants, visitor_origin, total_amount, currency, special_requests
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        RETURNING id, booking_code, status, tour_date, total_amount, currency`,
        [
          bookingId, bookingCode, user.id, tourPackage.provider_id, tourPackage.id,
          data.tourDate, data.participants, data.visitorOrigin, totalAmount,
          tourPackage.currency, data.specialRequests,
        ],
      );
      await client.query(
        `INSERT INTO booking_payments (id, booking_id, amount, currency)
         VALUES ($1, $2, $3, $4)`,
        [randomUUID(), bookingId, totalAmount, tourPackage.currency],
      );
      await client.query(
        `INSERT INTO notifications (id, user_id, title, body, href)
         VALUES ($1, $2, 'New booking request', $3, '/workspace')`,
        [randomUUID(), tourPackage.provider_id, `${user.name} requested ${data.participants} place(s) on ${data.tourDate}.`],
      );
      await client.query(
        `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, details)
         VALUES ($1, $2, 'booking.requested', 'booking', $3, $4::jsonb)`,
        [randomUUID(), user.id, bookingId, JSON.stringify({ bookingCode, packageId: data.packageId, participants: data.participants })],
      );
      await client.query("COMMIT");
      booking = { ...rows[0], id: String(rows[0].id), totalAmount: Number(rows[0].total_amount) };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }

    return NextResponse.json({ booking }, { status: 201 });
  } catch (error) {
    console.error("Booking request failed:", error.name);
    return NextResponse.json({ error: "Could not submit the booking request." }, { status: 503 });
  }
}

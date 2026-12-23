import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getUserFromRequest, isSameOriginRequest } from "../../../lib/admin-auth";
import { USER_ROLES } from "../../../lib/access-control";
import { connectToPostgres, isPostgresConfigured } from "../../../lib/postgres";
import { getHeldRooms, serializeProperty } from "../../../lib/property-data";
import { roomsLeft } from "../../../lib/rooms";
import { notifyReservationStaff } from "../../../lib/staff-notifications";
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
              properties.orange_money_number, properties.afrimoney_number,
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
        paymentMethod: row.payment_method,
        paymentReference: row.payment_reference,
        paymentNote: row.payment_note,
        // Shown only when there is something to pay, once the hotel has accepted the booking.
        payTo: row.reservation_type === "accommodation" && row.status === "confirmed" && row.payment_status === "not_charged" && !row.is_test
          ? { orange_money: row.orange_money_number, afrimoney: row.afrimoney_number }
          : null,
        isTest: row.is_test,
        roomName: row.room_name,
        bedType: row.bed_type,
        decisionNote: row.decision_note,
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
      let managerId = null;
      let destination = null;
      let checkIn = null;
      let checkOut = null;
      let visitDate = null;
      let nightlyRate = 0;
      let totalAmount = 0;
      let currency = "SLE";
      let reservationName = "";
      let room = null;
      let bedType = "";

      if (data.type === "accommodation") {
        const { rows } = await client.query(
          `SELECT *
           FROM properties
           WHERE slug = $1 AND status = 'published'
           FOR UPDATE`,
          [data.propertySlug],
        );
        property = rows[0] && serializeProperty(rows[0]);
        managerId = rows[0]?.manager_id;
        if (!property) {
          await client.query("ROLLBACK");
          return NextResponse.json({ error: "This accommodation is not currently available to book." }, { status: 404 });
        }
        if (!(property.price > 0)) {
          await client.query("ROLLBACK");
          return NextResponse.json({ error: "This property has no confirmed rate yet, so it cannot be booked online." }, { status: 409 });
        }
        if (property.roomTypes.length) {
          room = property.roomTypes.find((item) => item.id === data.roomTypeId);
          if (!room) {
            await client.query("ROLLBACK");
            return NextResponse.json({ error: "Choose one of the room types at this property." }, { status: 400 });
          }
        } else if (!data.bedType) {
          await client.query("ROLLBACK");
          return NextResponse.json({ error: "Choose a bed type." }, { status: 400 });
        }
        bedType = room?.bed || data.bedType;
        const guestsPerRoom = room?.maxGuests || property.maxGuests;
        if (guestsPerRoom && data.guests > guestsPerRoom * data.units) {
          await client.query("ROLLBACK");
          return NextResponse.json({ error: `${data.units} room(s) of this type can take up to ${guestsPerRoom * data.units} guest(s). Add a room or choose a larger one.` }, { status: 400 });
        }

        // The property row is locked above, so two travellers cannot take the last room together.
        const held = await getHeldRooms(client, property.adminId, data.checkIn, data.checkOut);
        const left = roomsLeft(property, held, data.checkIn, data.checkOut);
        const free = room ? left.rooms[room.id] : left.total;
        if (data.units > free) {
          await client.query("ROLLBACK");
          return NextResponse.json({
            error: free
              ? `Only ${free} of these rooms ${free === 1 ? "is" : "are"} free for those dates.`
              : "These rooms are fully booked for those dates. Choose other dates or another room type.",
          }, { status: 409 });
        }
        checkIn = data.checkIn;
        checkOut = data.checkOut;
        nightlyRate = room?.price || property.price;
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
          status, payment_status, is_test, special_requests, room_type_id, room_name, bed_type
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14,
          'pending', 'not_charged', FALSE, $15, $16, $17, $18
        )
        RETURNING id, booking_code, reservation_type, check_in, check_out, visit_date,
                  guests, units, total_amount, currency, status, room_name, bed_type`,
        [
          reservationId, bookingCode, user.id, data.type,
          property?.adminId || null, destination?.id || null, checkIn, checkOut, visitDate,
          data.guests, data.units, nightlyRate, totalAmount, currency, data.specialRequests,
          room?.id || null, room?.name || "", bedType,
        ],
      );
      await client.query(
        `INSERT INTO notifications (id, user_id, title, body, href)
         VALUES ($1, $2, 'Booking request sent', $3, '/workspace')`,
        [randomUUID(), user.id, `Your request ${bookingCode} for ${reservationName} is waiting for an answer.`],
      );
      await notifyReservationStaff(client, {
        type: data.type,
        managerId,
        body: data.type === "accommodation"
          ? `${user.name} requested ${data.units} room(s) at ${reservationName} from ${checkIn} to ${checkOut} (${bookingCode}).`
          : `${user.name} requested a visit to ${reservationName} on ${visitDate} for ${data.guests} guest(s) (${bookingCode}).`,
      });
      await client.query(
        `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, details)
         VALUES ($1, $2, 'reservation.requested', 'travel_reservation', $3, $4::jsonb)`,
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
        roomName: record.room_name,
        bedType: record.bed_type,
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
    return NextResponse.json({ error: "Could not send this booking request." }, { status: 503 });
  }
}

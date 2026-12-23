import { NextResponse } from "next/server";
import { getUserFromRequest } from "../../../../lib/admin-auth";
import { isAdminAccessRole, USER_ROLES } from "../../../../lib/access-control";
import { connectToPostgres, isPostgresConfigured } from "../../../../lib/postgres";

const PAGE_SIZE = 25;
const BOOKING_TYPES = new Set(["all", "tour", "accommodation", "destination_visit"]);

const ADMIN_BOOKINGS_CTE = `
  WITH all_bookings AS (
    SELECT bookings.id, bookings.booking_code, 'tour'::text AS booking_type,
           users.name AS tourist_name, users.email AS tourist_email, users.profile ->> 'phone' AS tourist_phone,
           NULL::uuid AS manager_id, ''::text AS room_name, ''::text AS bed_type,
           bookings.special_requests, tour_packages.title AS service_name,
           TO_CHAR(bookings.tour_date, 'YYYY-MM-DD') AS starts_on,
           NULL::text AS ends_on, bookings.participants::int AS guests,
           0::int AS units, bookings.total_amount, bookings.currency,
           bookings.status, COALESCE(booking_payments.status, 'pending') AS payment_status,
           booking_payments.method::text AS payment_method, booking_payments.reference::text AS payment_reference,
           FALSE AS has_proof, ''::text AS orange_money_number, ''::text AS afrimoney_number,
           FALSE AS is_test, bookings.created_at
    FROM bookings
    INNER JOIN users ON users.id = bookings.tourist_id
    INNER JOIN tour_packages ON tour_packages.id = bookings.package_id
    LEFT JOIN booking_payments ON booking_payments.booking_id = bookings.id

    UNION ALL

    SELECT reservations.id, reservations.booking_code,
           reservations.reservation_type AS booking_type,
           users.name AS tourist_name, users.email AS tourist_email, users.profile ->> 'phone' AS tourist_phone,
           properties.manager_id, reservations.room_name, reservations.bed_type,
           reservations.special_requests,
           COALESCE(properties.name, destinations.name) AS service_name,
           TO_CHAR(COALESCE(reservations.check_in, reservations.visit_date), 'YYYY-MM-DD') AS starts_on,
           TO_CHAR(reservations.check_out, 'YYYY-MM-DD') AS ends_on,
           reservations.guests::int AS guests, reservations.units::int AS units,
           reservations.total_amount, reservations.currency, reservations.status,
           reservations.payment_status, reservations.payment_method::text, reservations.payment_reference::text,
           EXISTS (SELECT 1 FROM payment_proofs WHERE payment_proofs.reservation_id = reservations.id) AS has_proof,
           COALESCE(properties.orange_money_number, '')::text, COALESCE(properties.afrimoney_number, '')::text,
           reservations.is_test, reservations.created_at
    FROM travel_reservations AS reservations
    INNER JOIN users ON users.id = reservations.tourist_id
    LEFT JOIN properties ON properties.id = reservations.property_id
    LEFT JOIN destinations ON destinations.id = reservations.destination_id
  )
`;

export async function GET(request) {
  if (!isPostgresConfigured()) {
    return NextResponse.json({ error: "Bookings are unavailable until PostgreSQL is configured." }, { status: 503 });
  }

  const searchParams = new URL(request.url).searchParams;
  const rawPage = searchParams.get("page") || "1";
  const page = Number(rawPage);
  const type = searchParams.get("type") || "all";
  const status = searchParams.get("status") || "all";
  const search = (searchParams.get("q") || "").trim().slice(0, 100);

  if (!Number.isSafeInteger(page) || page < 1 || page > Math.floor(Number.MAX_SAFE_INTEGER / PAGE_SIZE)) {
    return NextResponse.json({ error: "Choose a valid bookings page." }, { status: 400 });
  }
  if (!BOOKING_TYPES.has(type)) {
    return NextResponse.json({ error: "Choose a valid booking type filter." }, { status: 400 });
  }
  if (status.length > 20 || (!/^[a-z_]+$/.test(status) && status !== "all")) {
    return NextResponse.json({ error: "Choose a valid booking status filter." }, { status: 400 });
  }

  try {
    const user = await getUserFromRequest(request);
    if (!user || user.status !== "active") return NextResponse.json({ error: "Sign in to view bookings." }, { status: 401 });
    const isHotelOfficer = user.role === USER_ROLES.accommodationManager;
    if (!isAdminAccessRole(user.role) && !isHotelOfficer && user.role !== USER_ROLES.destinationManager) {
      return NextResponse.json({ error: "You cannot view these bookings." }, { status: 403 });
    }
    // Officers see only the bookings they decide: their own hotels, or destination visits.
    const scope = isAdminAccessRole(user.role) ? "all" : isHotelOfficer ? "hotel" : "visits";

    const pool = await connectToPostgres();
    const filters = [type, status, search ? `%${search}%` : "", scope, user.id];
    const where = `WHERE ($1 = 'all' OR booking_type = $1)
                     AND ($2 = 'all' OR status = $2 OR ($2 = 'payment_submitted' AND payment_status = 'submitted'))
                     AND ($3 = '' OR booking_code ILIKE $3 OR tourist_name ILIKE $3 OR service_name ILIKE $3)
                     AND ($4 = 'all' OR ($4 = 'hotel' AND manager_id = $5::uuid) OR ($4 = 'visits' AND booking_type = 'destination_visit'))`;
    const offset = (page - 1) * PAGE_SIZE;
    const [countResult, bookingsResult] = await Promise.all([
      pool.query(`${ADMIN_BOOKINGS_CTE} SELECT COUNT(*)::int AS total FROM all_bookings ${where}`, filters),
      pool.query(
        `${ADMIN_BOOKINGS_CTE}
         SELECT id, booking_code, booking_type, tourist_name, service_name, starts_on, ends_on,
                guests, units, total_amount, currency, status, payment_status,
                payment_method, payment_reference, has_proof, orange_money_number, afrimoney_number, is_test, created_at,
                tourist_email, tourist_phone, room_name, bed_type, special_requests
         FROM all_bookings
         ${where}
         ORDER BY created_at DESC, booking_code DESC
         LIMIT $6 OFFSET $7`,
        [...filters, PAGE_SIZE, offset],
      ),
    ]);

    const total = countResult.rows[0].total;
    return NextResponse.json({
      bookings: bookingsResult.rows.map((row) => ({
        id: String(row.id),
        code: row.booking_code,
        type: row.booking_type,
        touristName: row.tourist_name,
        touristEmail: row.tourist_email,
        touristPhone: row.tourist_phone || "",
        roomName: row.room_name,
        bedType: row.bed_type,
        specialRequests: row.special_requests,
        serviceName: row.service_name || "Unavailable listing",
        startsOn: row.starts_on,
        endsOn: row.ends_on,
        guests: row.guests,
        units: row.units,
        amount: Number(row.total_amount),
        currency: row.currency,
        status: row.status,
        paymentStatus: row.payment_status,
        paymentMethod: row.payment_method || "",
        paymentReference: row.payment_reference || "",
        hasProof: row.has_proof,
        payTo: { orange_money: row.orange_money_number, afrimoney: row.afrimoney_number },
        isTest: row.is_test,
        createdAt: row.created_at,
      })),
      pagination: {
        page,
        pageSize: PAGE_SIZE,
        total,
        totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
      },
    });
  } catch (error) {
    console.error("Admin bookings lookup failed:", error.name);
    return NextResponse.json({ error: "Could not load platform bookings." }, { status: 503 });
  }
}

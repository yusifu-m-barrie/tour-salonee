import { NextResponse } from "next/server";
import { getUserFromRequest } from "../../../../lib/admin-auth";
import { AUTHORITY_ACCESS_ROLES, isProviderAccessRole, USER_ROLES } from "../../../../lib/access-control";
import { connectToPostgres, isPostgresConfigured } from "../../../../lib/postgres";

async function getAdministratorOverview(pool) {
  const [
    metricsResult,
    revenueResult,
    registrationsResult,
    userSegmentsResult,
    bookingsResult,
    destinationResult,
    activityResult,
    activityByDayResult,
    recentBookingsResult,
  ] = await Promise.all([
    pool.query(
      `SELECT
         (SELECT COUNT(*) FROM users)::int AS users,
         (SELECT COUNT(*) FROM destinations)::int AS destinations,
         (SELECT COUNT(*) FROM users WHERE role IN ('tour_operator','tour_guide','accommodation_manager','transport_provider') AND status = 'active')::int AS businesses,
         ((SELECT COUNT(*) FROM bookings) + (SELECT COUNT(*) FROM travel_reservations))::int AS bookings,
         (SELECT COUNT(*) FROM provider_applications WHERE status = 'pending')::int AS pending_approvals`,
    ),
    pool.query(
      `SELECT currency, SUM(amount)::numeric AS amount
       FROM (
         SELECT currency, amount FROM booking_payments WHERE status = 'paid'
         UNION ALL
         SELECT currency, total_amount FROM travel_reservations WHERE payment_status = 'paid'
       ) AS paid
       GROUP BY currency ORDER BY currency`,
    ),
    pool.query(
      `SELECT TO_CHAR(month_start, 'Mon') AS label, month_start,
              COUNT(users.id)::int AS count
       FROM generate_series(
         date_trunc('month', CURRENT_DATE) - INTERVAL '11 months',
         date_trunc('month', CURRENT_DATE),
         INTERVAL '1 month'
       ) AS months(month_start)
       LEFT JOIN users ON date_trunc('month', users.created_at) = months.month_start
       GROUP BY months.month_start ORDER BY months.month_start`,
    ),
    pool.query(
      `SELECT
         COUNT(*) FILTER (WHERE created_at >= CURRENT_DATE - INTERVAL '30 days')::int AS recent,
         COUNT(*) FILTER (WHERE created_at < CURRENT_DATE - INTERVAL '30 days')::int AS earlier
       FROM users`,
    ),
    pool.query(
      `SELECT status, SUM(count)::int AS count
       FROM (
         SELECT status, COUNT(*)::int AS count FROM bookings GROUP BY status
         UNION ALL
         SELECT status, COUNT(*)::int AS count FROM travel_reservations GROUP BY status
       ) AS booking_statuses
       GROUP BY status ORDER BY status`,
    ),
    pool.query(
      `SELECT destinations.name, destinations.district, COUNT(trip_checkins.id)::int AS visits
       FROM destinations
       LEFT JOIN trip_checkins ON trip_checkins.destination_id = destinations.id
       GROUP BY destinations.id
       ORDER BY visits DESC, destinations.name ASC
       LIMIT 6`,
    ),
    pool.query(
      `SELECT audit_logs.id, audit_logs.action, audit_logs.entity_type,
              audit_logs.created_at, users.name AS actor_name
       FROM audit_logs
       LEFT JOIN users ON users.id = audit_logs.actor_id
       ORDER BY audit_logs.created_at DESC
       LIMIT 8`,
    ),
    pool.query(
      `SELECT TO_CHAR(days.day, 'Dy') AS label, COUNT(audit_logs.id)::int AS count
       FROM generate_series(
         CURRENT_DATE - INTERVAL '6 days',
         CURRENT_DATE,
         INTERVAL '1 day'
       ) AS days(day)
       LEFT JOIN audit_logs
         ON audit_logs.created_at >= days.day
        AND audit_logs.created_at < days.day + INTERVAL '1 day'
       GROUP BY days.day ORDER BY days.day`,
    ),
    pool.query(
      `SELECT bookings.id, bookings.booking_code, bookings.status, bookings.tour_date,
              bookings.total_amount, bookings.currency, users.name AS tourist_name,
              tour_packages.title AS package_title
       FROM bookings
       INNER JOIN users ON users.id = bookings.tourist_id
       INNER JOIN tour_packages ON tour_packages.id = bookings.package_id
       ORDER BY bookings.created_at DESC LIMIT 8`,
    ),
  ]);
  const metrics = metricsResult.rows[0];
  return {
    role: USER_ROLES.superAdmin,
    metrics: {
      users: metrics.users,
      destinations: metrics.destinations,
      businesses: metrics.businesses,
      bookings: metrics.bookings,
      pendingApprovals: metrics.pending_approvals,
      revenueByCurrency: revenueResult.rows.map((row) => ({ currency: row.currency, amount: Number(row.amount) })),
    },
    registrations: registrationsResult.rows.map((row) => ({ label: row.label, count: row.count })),
    userSegments: {
      recent: userSegmentsResult.rows[0]?.recent || 0,
      earlier: userSegmentsResult.rows[0]?.earlier || 0,
    },
    bookingStats: bookingsResult.rows.map((row) => ({ status: row.status, count: row.count })),
    destinationStats: destinationResult.rows,
    activity: activityResult.rows.map((row) => ({
      id: String(row.id),
      action: row.action,
      entityType: row.entity_type,
      actorName: row.actor_name || "System",
      createdAt: row.created_at,
    })),
    activityByDay: activityByDayResult.rows.map((row) => ({ label: row.label, count: row.count })),
    recentBookings: recentBookingsResult.rows.map((row) => ({
      id: String(row.id),
      code: row.booking_code,
      status: row.status,
      tourDate: row.tour_date,
      amount: Number(row.total_amount),
      currency: row.currency,
      touristName: row.tourist_name,
      packageTitle: row.package_title,
    })),
  };
}

async function getAuthorityOverview(pool) {
  const [
    metricsResult,
    monthlyVisitsResult,
    districtVisitsResult,
    popularDestinationsResult,
    registrationsResult,
    announcementsResult,
  ] = await Promise.all([
    pool.query(
      `SELECT
         (SELECT COUNT(*) FROM destinations WHERE status = 'published')::int AS destinations,
         (SELECT COUNT(*) FROM users WHERE role IN ('tour_operator','tour_guide','accommodation_manager','transport_provider') AND status = 'active')::int AS businesses,
         (SELECT COUNT(*) FROM trip_checkins)::int AS visits,
         (SELECT COUNT(*) FROM trip_checkins WHERE visitor_origin = 'domestic')::int AS domestic_visits,
         (SELECT COUNT(*) FROM trip_checkins WHERE visitor_origin = 'international')::int AS international_visits,
         (SELECT COUNT(*) FROM provider_applications WHERE status = 'pending')::int AS pending_registrations`,
    ),
    pool.query(
      `SELECT TO_CHAR(month_start, 'Mon') AS label, month_start,
              COUNT(trip_checkins.id)::int AS count
       FROM generate_series(
         date_trunc('month', CURRENT_DATE) - INTERVAL '5 months',
         date_trunc('month', CURRENT_DATE),
         INTERVAL '1 month'
       ) AS months(month_start)
       LEFT JOIN trip_checkins ON date_trunc('month', trip_checkins.visit_date) = months.month_start
       GROUP BY months.month_start ORDER BY months.month_start`,
    ),
    pool.query(
      `SELECT destinations.district, COUNT(trip_checkins.id)::int AS visits
       FROM destinations
       LEFT JOIN trip_checkins ON trip_checkins.destination_id = destinations.id
       GROUP BY destinations.district ORDER BY visits DESC, destinations.district ASC`,
    ),
    pool.query(
      `SELECT destinations.id, destinations.name, destinations.district,
              COUNT(trip_checkins.id)::int AS visits
       FROM destinations
       LEFT JOIN trip_checkins ON trip_checkins.destination_id = destinations.id
       WHERE destinations.status = 'published'
       GROUP BY destinations.id ORDER BY visits DESC, destinations.name ASC LIMIT 6`,
    ),
    pool.query(
      `SELECT TO_CHAR(month_start, 'Mon') AS label, month_start,
              COUNT(provider_applications.id)::int AS count
       FROM generate_series(
         date_trunc('month', CURRENT_DATE) - INTERVAL '5 months',
         date_trunc('month', CURRENT_DATE),
         INTERVAL '1 month'
       ) AS months(month_start)
       LEFT JOIN provider_applications ON date_trunc('month', provider_applications.created_at) = months.month_start
       GROUP BY months.month_start ORDER BY months.month_start`,
    ),
    pool.query(
      `SELECT id, title, body, audience, published_at
       FROM announcements
       WHERE status = 'published'
       ORDER BY published_at DESC
       LIMIT 6`,
    ),
  ]);

  return {
    role: USER_ROLES.authorityAdmin,
    metrics: metricsResult.rows[0],
    monthlyVisits: monthlyVisitsResult.rows.map((row) => ({ label: row.label, count: row.count })),
    districtVisits: districtVisitsResult.rows,
    popularDestinations: popularDestinationsResult.rows.map((row) => ({
      id: String(row.id),
      name: row.name,
      district: row.district,
      visits: row.visits,
    })),
    businessRegistrations: registrationsResult.rows.map((row) => ({ label: row.label, count: row.count })),
    announcements: announcementsResult.rows,
  };
}

async function getProviderOverview(pool, userId) {
  const [
    metricsResult,
    revenueResult,
    packagesResult,
    bookingsResult,
    reviewsResult,
  ] = await Promise.all([
    pool.query(
      `SELECT
         (SELECT COUNT(*) FROM tour_packages WHERE provider_id = $1)::int AS packages,
         (SELECT COUNT(*) FROM bookings WHERE provider_id = $1)::int AS bookings,
         (SELECT COUNT(*) FROM bookings WHERE provider_id = $1 AND status = 'pending')::int AS pending_bookings,
         (SELECT COUNT(*) FROM bookings WHERE provider_id = $1 AND status = 'confirmed')::int AS confirmed_bookings,
         (SELECT COUNT(*) FROM bookings WHERE provider_id = $1 AND status = 'completed')::int AS completed_bookings`,
      [userId],
    ),
    pool.query(
      `SELECT currency, SUM(amount)::numeric AS amount
       FROM (
         SELECT booking_payments.currency, booking_payments.amount
         FROM booking_payments
         INNER JOIN bookings ON bookings.id = booking_payments.booking_id
         WHERE bookings.provider_id = $1 AND booking_payments.status = 'paid'
         UNION ALL
         SELECT reservations.currency, reservations.total_amount
         FROM travel_reservations AS reservations
         INNER JOIN properties ON properties.id = reservations.property_id
         WHERE properties.manager_id = $1 AND reservations.payment_status = 'paid'
       ) AS paid
       GROUP BY currency ORDER BY currency`,
      [userId],
    ),
    pool.query(
      `SELECT tour_packages.id, tour_packages.title, tour_packages.status,
              tour_packages.price, tour_packages.currency, tour_packages.updated_at,
              destinations.name AS destination_name,
              COUNT(bookings.id)::int AS booking_count
       FROM tour_packages
       INNER JOIN destinations ON destinations.id = tour_packages.destination_id
       LEFT JOIN bookings ON bookings.package_id = tour_packages.id
       WHERE tour_packages.provider_id = $1
       GROUP BY tour_packages.id, destinations.name
       ORDER BY tour_packages.updated_at DESC LIMIT 8`,
      [userId],
    ),
    pool.query(
      `SELECT bookings.id, bookings.booking_code, bookings.tour_date, bookings.participants,
              bookings.status, bookings.total_amount, bookings.currency, bookings.visitor_origin,
              users.name AS tourist_name, tour_packages.title AS package_title,
              booking_payments.status AS payment_status,
              destinations.name AS destination_name
       FROM bookings
       INNER JOIN users ON users.id = bookings.tourist_id
       INNER JOIN tour_packages ON tour_packages.id = bookings.package_id
       INNER JOIN destinations ON destinations.id = tour_packages.destination_id
       INNER JOIN booking_payments ON booking_payments.booking_id = bookings.id
       WHERE bookings.provider_id = $1
       ORDER BY bookings.tour_date ASC, bookings.created_at DESC LIMIT 12`,
      [userId],
    ),
    pool.query(
      `SELECT booking_reviews.id, booking_reviews.rating, booking_reviews.comment,
              booking_reviews.created_at, users.name AS tourist_name,
              tour_packages.title AS package_title
       FROM booking_reviews
       INNER JOIN users ON users.id = booking_reviews.tourist_id
       INNER JOIN bookings ON bookings.id = booking_reviews.booking_id
       INNER JOIN tour_packages ON tour_packages.id = bookings.package_id
       WHERE booking_reviews.provider_id = $1
       ORDER BY booking_reviews.created_at DESC LIMIT 8`,
      [userId],
    ),
  ]);

  return {
    metrics: metricsResult.rows[0],
    revenueByCurrency: revenueResult.rows.map((row) => ({ currency: row.currency, amount: Number(row.amount) })),
    packages: packagesResult.rows.map((row) => ({
      id: String(row.id),
      title: row.title,
      destinationName: row.destination_name,
      status: row.status,
      price: Number(row.price),
      currency: row.currency,
      bookingCount: row.booking_count,
      updatedAt: row.updated_at,
    })),
    bookings: bookingsResult.rows.map((row) => ({
      id: String(row.id),
      code: row.booking_code,
      tourDate: row.tour_date,
      participants: row.participants,
      status: row.status,
      totalAmount: Number(row.total_amount),
      currency: row.currency,
      visitorOrigin: row.visitor_origin,
      paymentStatus: row.payment_status,
      touristName: row.tourist_name,
      packageTitle: row.package_title,
      destinationName: row.destination_name,
    })),
    reviews: reviewsResult.rows,
  };
}

async function getTouristOverview(pool, userId, profile) {
  const [
    bookingsResult,
    paymentsResult,
    favoritesResult,
    reviewsResult,
    notificationsResult,
    packagesResult,
  ] = await Promise.all([
    pool.query(
      `SELECT bookings.id, bookings.booking_code, bookings.tour_date, bookings.participants,
              bookings.status, bookings.total_amount, bookings.currency, bookings.visitor_origin,
              tour_packages.title AS package_title, destinations.name AS destination_name,
              users.name AS provider_name
       FROM bookings
       INNER JOIN tour_packages ON tour_packages.id = bookings.package_id
       INNER JOIN destinations ON destinations.id = tour_packages.destination_id
       INNER JOIN users ON users.id = bookings.provider_id
       WHERE bookings.tourist_id = $1
       ORDER BY bookings.tour_date DESC, bookings.created_at DESC LIMIT 50`,
      [userId],
    ),
    pool.query(
      `SELECT booking_payments.id, booking_payments.amount, booking_payments.currency,
              booking_payments.status, booking_payments.method, booking_payments.reference,
              booking_payments.recorded_at, bookings.booking_code, tour_packages.title AS package_title
       FROM booking_payments
       INNER JOIN bookings ON bookings.id = booking_payments.booking_id
       INNER JOIN tour_packages ON tour_packages.id = bookings.package_id
       WHERE bookings.tourist_id = $1
       ORDER BY booking_payments.created_at DESC LIMIT 30`,
      [userId],
    ),
    pool.query(
      `SELECT tourist_favorites.id, tourist_favorites.destination_id, tourist_favorites.package_id,
              destinations.name AS destination_name, destinations.slug AS destination_slug,
              tour_packages.title AS package_title, tour_packages.slug AS package_slug
       FROM tourist_favorites
       LEFT JOIN destinations ON destinations.id = tourist_favorites.destination_id
       LEFT JOIN tour_packages ON tour_packages.id = tourist_favorites.package_id
       WHERE tourist_favorites.tourist_id = $1
       ORDER BY tourist_favorites.created_at DESC LIMIT 50`,
      [userId],
    ),
    pool.query(
      `SELECT booking_reviews.id, booking_reviews.rating, booking_reviews.comment,
              booking_reviews.created_at, bookings.booking_code, tour_packages.title AS package_title
       FROM booking_reviews
       INNER JOIN bookings ON bookings.id = booking_reviews.booking_id
       INNER JOIN tour_packages ON tour_packages.id = bookings.package_id
       WHERE booking_reviews.tourist_id = $1
       ORDER BY booking_reviews.created_at DESC LIMIT 30`,
      [userId],
    ),
    pool.query(
      `SELECT id, title, body, href, read_at, created_at
       FROM notifications WHERE user_id = $1
       ORDER BY created_at DESC LIMIT 30`,
      [userId],
    ),
    pool.query(
      `SELECT tour_packages.id, tour_packages.destination_id, tour_packages.max_group_size,
              tour_packages.title, tour_packages.slug,
              tour_packages.description, tour_packages.duration_days, tour_packages.price,
              tour_packages.currency, tour_packages.start_location, tour_packages.includes,
              destinations.name AS destination_name, destinations.district,
              users.name AS provider_name
       FROM tour_packages
       INNER JOIN destinations ON destinations.id = tour_packages.destination_id
       INNER JOIN users ON users.id = tour_packages.provider_id
       WHERE tour_packages.status = 'published' AND destinations.status = 'published'
       ORDER BY destinations.featured DESC, tour_packages.created_at DESC LIMIT 12`,
    ),
  ]);
  const bookings = bookingsResult.rows.map((row) => ({
    id: String(row.id),
    code: row.booking_code,
    tourDate: row.tour_date,
    participants: row.participants,
    status: row.status,
    totalAmount: Number(row.total_amount),
    currency: row.currency,
    visitorOrigin: row.visitor_origin,
    packageTitle: row.package_title,
    destinationName: row.destination_name,
    providerName: row.provider_name,
  }));
  const packages = packagesResult.rows.map((row) => ({
    id: String(row.id),
    destinationId: String(row.destination_id),
    title: row.title,
    slug: row.slug,
    description: row.description,
    durationDays: Number(row.duration_days),
    maxGroupSize: Number(row.max_group_size),
    price: Number(row.price),
    currency: row.currency,
    startLocation: row.start_location,
    includes: row.includes,
    destinationName: row.destination_name,
    district: row.district,
    providerName: row.provider_name,
  }));

  return {
    profile: { name: "", ...profile },
    bookings,
    upcomingTrips: bookings.filter((booking) => booking.status === "confirmed" && booking.tourDate >= new Date().toISOString().slice(0, 10)),
    bookingHistory: bookings.filter((booking) => ["completed", "cancelled", "rejected"].includes(booking.status)),
    payments: paymentsResult.rows.map((row) => ({ ...row, id: String(row.id), amount: Number(row.amount) })),
    favorites: favoritesResult.rows.map((row) => ({
      id: String(row.id),
      destinationId: row.destination_id ? String(row.destination_id) : null,
      packageId: row.package_id ? String(row.package_id) : null,
      destinationName: row.destination_name,
      destinationSlug: row.destination_slug,
      packageTitle: row.package_title,
      packageSlug: row.package_slug,
    })),
    reviews: reviewsResult.rows,
    notifications: notificationsResult.rows.map((row) => ({ ...row, id: String(row.id) })),
    packages,
  };
}

export async function GET(request) {
  if (!isPostgresConfigured()) {
    return NextResponse.json({ error: "Dashboard data is unavailable until PostgreSQL is configured." }, { status: 503 });
  }

  try {
    const user = await getUserFromRequest(request);
    if (!user) return NextResponse.json({ error: "Sign in to load your dashboard." }, { status: 401 });
    if (user.status !== "active") {
      return NextResponse.json({ role: user.role, status: user.status, profile: user.profile });
    }

    const pool = await connectToPostgres();
    if (user.role === USER_ROLES.superAdmin) {
      return NextResponse.json(await getAdministratorOverview(pool));
    }
    if (AUTHORITY_ACCESS_ROLES.includes(user.role)) {
      return NextResponse.json(await getAuthorityOverview(pool));
    }
    if (isProviderAccessRole(user.role)) {
      return NextResponse.json({
        role: user.role,
        ...(await getProviderOverview(pool, user.id)),
      });
    }
    if (user.role === USER_ROLES.tourist) {
      return NextResponse.json({
        role: user.role,
        ...(await getTouristOverview(pool, user.id, user.profile)),
      });
    }

    return NextResponse.json({ error: "A dashboard is not configured for this role." }, { status: 403 });
  } catch (error) {
    console.error("Dashboard overview failed:", error.name);
    return NextResponse.json({ error: "Could not load dashboard data." }, { status: 503 });
  }
}

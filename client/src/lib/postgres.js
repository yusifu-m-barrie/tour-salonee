import pg from "pg";

const { Pool, types } = pg;

// Keep DATE columns as "YYYY-MM-DD" text. The driver's default is a Date object at
// local midnight, which never compares correctly with the date strings used here.
types.setTypeParser(types.builtins.DATE, (value) => value);

const globalForPostgres = globalThis;

const schemaSql = `
  CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY,
    name VARCHAR(80) NOT NULL,
    email VARCHAR(254) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role VARCHAR(40) NOT NULL CHECK (role IN (
      'super_admin', 'tourism_authority_admin', 'tour_operator',
      'destination_manager', 'tour_guide', 'accommodation_manager',
      'transport_provider', 'tourist', 'customer_support'
    )),
    status VARCHAR(16) NOT NULL DEFAULT 'active'
      CHECK (status IN ('pending', 'active', 'rejected', 'suspended')),
    profile JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(profile) = 'object'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE UNIQUE INDEX IF NOT EXISTS users_single_super_admin_idx
    ON users (role) WHERE role = 'super_admin';
  CREATE INDEX IF NOT EXISTS users_role_status_idx ON users (role, status);

  CREATE TABLE IF NOT EXISTS user_sessions (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash CHAR(64) NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS user_sessions_expiry_idx ON user_sessions (expires_at);

  -- email_hash also holds the hashed device and network address that attempts are counted for.
  CREATE TABLE IF NOT EXISTS sign_in_attempts (
    email_hash CHAR(64) PRIMARY KEY,
    attempts INTEGER NOT NULL,
    window_started_at TIMESTAMPTZ NOT NULL
  );
  CREATE TABLE IF NOT EXISTS known_devices (
    token_hash CHAR(64) PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL
  );
  CREATE INDEX IF NOT EXISTS known_devices_expiry_idx ON known_devices (expires_at);

  CREATE TABLE IF NOT EXISTS user_invitations (
    id UUID PRIMARY KEY,
    email VARCHAR(254) NOT NULL,
    token_hash CHAR(64) NOT NULL UNIQUE,
    role VARCHAR(40) NOT NULL CHECK (role IN (
      'tourism_authority_admin', 'destination_manager', 'tour_operator', 'tour_guide',
      'accommodation_manager', 'transport_provider', 'customer_support'
    )),
    invited_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL,
    accepted_at TIMESTAMPTZ,
    accepted_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  ALTER TABLE user_invitations DROP CONSTRAINT IF EXISTS user_invitations_role_check;
  ALTER TABLE user_invitations ADD CONSTRAINT user_invitations_role_check CHECK (role IN (
    'tourism_authority_admin', 'destination_manager', 'tour_operator', 'tour_guide',
    'accommodation_manager', 'transport_provider', 'customer_support'
  ));
  ALTER TABLE user_invitations ADD COLUMN IF NOT EXISTS accepted_user_id UUID REFERENCES users(id) ON DELETE SET NULL;
  CREATE INDEX IF NOT EXISTS user_invitations_expiry_idx ON user_invitations (expires_at);
  CREATE UNIQUE INDEX IF NOT EXISTS user_invitations_pending_email_idx
    ON user_invitations (email) WHERE accepted_at IS NULL;

  CREATE TABLE IF NOT EXISTS provider_applications (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(40) NOT NULL CHECK (role IN (
      'tour_operator', 'tour_guide', 'accommodation_manager', 'transport_provider'
    )),
    organization_name VARCHAR(120) NOT NULL DEFAULT '',
    phone VARCHAR(40) NOT NULL DEFAULT '',
    application_note VARCHAR(2000) NOT NULL DEFAULT '',
    status VARCHAR(16) NOT NULL DEFAULT 'pending'
      CHECK (status IN ('pending', 'approved', 'rejected')),
    reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    review_note VARCHAR(1000) NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS provider_applications_status_idx
    ON provider_applications (status, created_at DESC);

  CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY,
    actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(80) NOT NULL,
    entity_type VARCHAR(60) NOT NULL,
    entity_id UUID,
    details JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(details) = 'object'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS audit_logs_created_at_idx ON audit_logs (created_at DESC);
  CREATE INDEX IF NOT EXISTS audit_logs_entity_idx ON audit_logs (entity_id, created_at DESC);

  CREATE TABLE IF NOT EXISTS properties (
    id UUID PRIMARY KEY,
    slug VARCHAR(90) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    location VARCHAR(160) NOT NULL,
    city VARCHAR(80) NOT NULL,
    category VARCHAR(40) NOT NULL CHECK (category IN (
      'Hotels', 'Beach stays', 'Boutique hotels', 'Island escapes',
      'Nature stays', 'Guest houses', 'Apartments'
    )),
    description VARCHAR(3000) NOT NULL,
    price NUMERIC(12, 2) NOT NULL CHECK (price >= 0),
    currency VARCHAR(3) NOT NULL CHECK (currency IN ('SLE', 'USD', 'EUR', 'GBP')),
    rating NUMERIC(2, 1) CHECK (rating >= 0 AND rating <= 5),
    reviews INTEGER NOT NULL DEFAULT 0 CHECK (reviews >= 0),
    images JSONB NOT NULL CHECK (
      jsonb_typeof(images) = 'array' AND jsonb_array_length(images) BETWEEN 1 AND 50
    ),
    amenities JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(amenities) = 'array'),
    max_guests INTEGER CHECK (max_guests BETWEEN 1 AND 100),
    inventory_units INTEGER NOT NULL DEFAULT 1 CHECK (inventory_units BETWEEN 1 AND 100),
    check_in_from VARCHAR(20) NOT NULL DEFAULT '',
    check_out_by VARCHAR(20) NOT NULL DEFAULT '',
    cancellation_policy VARCHAR(500) NOT NULL DEFAULT '',
    featured BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(10) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  ALTER TABLE properties DROP CONSTRAINT IF EXISTS properties_category_check;
  ALTER TABLE properties ADD CONSTRAINT properties_category_check CHECK (category IN (
    'Hotels', 'Beach stays', 'Boutique hotels', 'Island escapes',
    'Nature stays', 'Guest houses', 'Apartments'
  ));
  ALTER TABLE properties DROP CONSTRAINT IF EXISTS properties_images_check;
  ALTER TABLE properties ADD CONSTRAINT properties_images_check CHECK (
    jsonb_typeof(images) = 'array' AND jsonb_array_length(images) BETWEEN 1 AND 50
  );
  ALTER TABLE properties ADD COLUMN IF NOT EXISTS inventory_units INTEGER NOT NULL DEFAULT 1;
  ALTER TABLE properties DROP CONSTRAINT IF EXISTS properties_inventory_units_check;
  ALTER TABLE properties ADD CONSTRAINT properties_inventory_units_check
    CHECK (inventory_units BETWEEN 1 AND 100);
  CREATE INDEX IF NOT EXISTS properties_public_listing_idx
    ON properties (status, featured DESC, name ASC);

  CREATE TABLE IF NOT EXISTS destinations (
    id UUID PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    slug VARCHAR(120) NOT NULL UNIQUE,
    district VARCHAR(100) NOT NULL,
    category VARCHAR(20) NOT NULL DEFAULT 'culture',
    description VARCHAR(3000) NOT NULL,
    image_url VARCHAR(2048) NOT NULL DEFAULT '',
    images JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(images) = 'array'),
    status VARCHAR(10) NOT NULL DEFAULT 'draft'
      CHECK (status IN ('draft', 'published')),
    featured BOOLEAN NOT NULL DEFAULT FALSE,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  ALTER TABLE destinations ADD COLUMN IF NOT EXISTS images JSONB NOT NULL DEFAULT '[]'::jsonb;
  ALTER TABLE destinations ADD COLUMN IF NOT EXISTS category VARCHAR(20) NOT NULL DEFAULT 'culture';
  ALTER TABLE destinations DROP CONSTRAINT IF EXISTS destinations_category_check;
  ALTER TABLE destinations ADD CONSTRAINT destinations_category_check
    CHECK (category IN ('beach', 'island', 'nature', 'culture'));
  ALTER TABLE destinations DROP CONSTRAINT IF EXISTS destinations_images_check;
  ALTER TABLE destinations ADD CONSTRAINT destinations_images_check CHECK (
    jsonb_typeof(images) = 'array' AND jsonb_array_length(images) <= 50
  );
  UPDATE destinations
  SET images = jsonb_build_array(jsonb_build_object('url', image_url, 'alt', name))
  WHERE jsonb_array_length(images) = 0 AND image_url <> '';
  CREATE INDEX IF NOT EXISTS destinations_public_idx
    ON destinations (status, featured DESC, name);

  CREATE TABLE IF NOT EXISTS tour_packages (
    id UUID PRIMARY KEY,
    provider_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    destination_id UUID NOT NULL REFERENCES destinations(id) ON DELETE RESTRICT,
    title VARCHAR(140) NOT NULL,
    slug VARCHAR(140) NOT NULL,
    description VARCHAR(3000) NOT NULL,
    duration_days SMALLINT NOT NULL CHECK (duration_days BETWEEN 1 AND 30),
    max_group_size SMALLINT NOT NULL CHECK (max_group_size BETWEEN 1 AND 100),
    price NUMERIC(12, 2) NOT NULL CHECK (price >= 0),
    currency VARCHAR(3) NOT NULL CHECK (currency IN ('SLE', 'USD', 'EUR', 'GBP')),
    start_location VARCHAR(160) NOT NULL,
    images JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(images) = 'array'),
    includes JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(includes) = 'array'),
    status VARCHAR(10) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (provider_id, slug)
  );
  ALTER TABLE tour_packages ADD COLUMN IF NOT EXISTS images JSONB NOT NULL DEFAULT '[]'::jsonb;
  ALTER TABLE tour_packages DROP CONSTRAINT IF EXISTS tour_packages_images_check;
  ALTER TABLE tour_packages ADD CONSTRAINT tour_packages_images_check CHECK (
    jsonb_typeof(images) = 'array' AND jsonb_array_length(images) <= 50
  );
  CREATE INDEX IF NOT EXISTS tour_packages_public_idx
    ON tour_packages (status, destination_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS tour_packages_provider_idx
    ON tour_packages (provider_id, updated_at DESC);

  CREATE TABLE IF NOT EXISTS bookings (
    id UUID PRIMARY KEY,
    booking_code VARCHAR(24) NOT NULL UNIQUE,
    tourist_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    provider_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    package_id UUID NOT NULL REFERENCES tour_packages(id) ON DELETE RESTRICT,
    tour_date DATE NOT NULL,
    participants SMALLINT NOT NULL CHECK (participants BETWEEN 1 AND 100),
    visitor_origin VARCHAR(16) NOT NULL CHECK (visitor_origin IN ('domestic', 'international')),
    total_amount NUMERIC(12, 2) NOT NULL CHECK (total_amount >= 0),
    currency VARCHAR(3) NOT NULL CHECK (currency IN ('SLE', 'USD', 'EUR', 'GBP')),
    status VARCHAR(16) NOT NULL DEFAULT 'pending'
      CHECK (status IN ('pending', 'confirmed', 'rejected', 'cancelled', 'completed')),
    special_requests VARCHAR(1000) NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS bookings_tourist_idx
    ON bookings (tourist_id, tour_date DESC, created_at DESC);
  CREATE INDEX IF NOT EXISTS bookings_provider_idx
    ON bookings (provider_id, status, tour_date);
  CREATE INDEX IF NOT EXISTS bookings_package_date_idx
    ON bookings (package_id, tour_date, status);

  CREATE TABLE IF NOT EXISTS booking_payments (
    id UUID PRIMARY KEY,
    booking_id UUID NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE RESTRICT,
    amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
    currency VARCHAR(3) NOT NULL CHECK (currency IN ('SLE', 'USD', 'EUR', 'GBP')),
    status VARCHAR(16) NOT NULL DEFAULT 'pending'
      CHECK (status IN ('pending', 'paid', 'refunded', 'void')),
    method VARCHAR(24) NOT NULL DEFAULT '',
    reference VARCHAR(120) NOT NULL DEFAULT '',
    recorded_by UUID REFERENCES users(id) ON DELETE SET NULL,
    recorded_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS booking_payments_status_idx
    ON booking_payments (status, currency, recorded_at DESC);

  CREATE TABLE IF NOT EXISTS trip_checkins (
    id UUID PRIMARY KEY,
    booking_id UUID NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE RESTRICT,
    destination_id UUID NOT NULL REFERENCES destinations(id) ON DELETE RESTRICT,
    recorded_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    visitor_origin VARCHAR(16) NOT NULL CHECK (visitor_origin IN ('domestic', 'international')),
    visit_date DATE NOT NULL,
    notes VARCHAR(500) NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS trip_checkins_date_idx
    ON trip_checkins (visit_date DESC, destination_id);

  CREATE TABLE IF NOT EXISTS booking_reviews (
    id UUID PRIMARY KEY,
    booking_id UUID NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE RESTRICT,
    tourist_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    provider_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment VARCHAR(1000) NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS booking_reviews_provider_idx
    ON booking_reviews (provider_id, created_at DESC);

  CREATE TABLE IF NOT EXISTS tourist_favorites (
    id UUID PRIMARY KEY,
    tourist_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    destination_id UUID REFERENCES destinations(id) ON DELETE CASCADE,
    package_id UUID REFERENCES tour_packages(id) ON DELETE CASCADE,
    CHECK (
      (destination_id IS NOT NULL AND package_id IS NULL) OR
      (destination_id IS NULL AND package_id IS NOT NULL)
    ),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE UNIQUE INDEX IF NOT EXISTS tourist_favorite_destination_idx
    ON tourist_favorites (tourist_id, destination_id) WHERE destination_id IS NOT NULL;
  CREATE UNIQUE INDEX IF NOT EXISTS tourist_favorite_package_idx
    ON tourist_favorites (tourist_id, package_id) WHERE package_id IS NOT NULL;

  CREATE TABLE IF NOT EXISTS announcements (
    id UUID PRIMARY KEY,
    title VARCHAR(160) NOT NULL,
    body VARCHAR(3000) NOT NULL,
    audience VARCHAR(16) NOT NULL DEFAULT 'all'
      CHECK (audience IN ('all', 'tourists', 'providers')),
    status VARCHAR(10) NOT NULL DEFAULT 'draft'
      CHECK (status IN ('draft', 'published')),
    published_at TIMESTAMPTZ,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS announcements_public_idx
    ON announcements (status, published_at DESC);

  CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(160) NOT NULL,
    body VARCHAR(500) NOT NULL,
    href VARCHAR(300) NOT NULL DEFAULT '/workspace',
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS notifications_user_idx
    ON notifications (user_id, read_at, created_at DESC);

  CREATE TABLE IF NOT EXISTS travel_reservations (
    id UUID PRIMARY KEY,
    booking_code VARCHAR(24) NOT NULL UNIQUE,
    tourist_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    reservation_type VARCHAR(24) NOT NULL
      CHECK (reservation_type IN ('accommodation', 'destination_visit')),
    property_id UUID REFERENCES properties(id) ON DELETE RESTRICT,
    destination_id UUID REFERENCES destinations(id) ON DELETE RESTRICT,
    check_in DATE,
    check_out DATE,
    visit_date DATE,
    guests SMALLINT NOT NULL CHECK (guests BETWEEN 1 AND 100),
    units SMALLINT NOT NULL DEFAULT 0 CHECK (units BETWEEN 0 AND 100),
    nightly_rate NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (nightly_rate >= 0),
    total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
    currency VARCHAR(3) NOT NULL DEFAULT 'SLE'
      CHECK (currency IN ('SLE', 'USD', 'EUR', 'GBP')),
    status VARCHAR(16) NOT NULL DEFAULT 'confirmed'
      CHECK (status IN ('confirmed', 'cancelled')),
    payment_status VARCHAR(16) NOT NULL DEFAULT 'not_charged'
      CHECK (payment_status = 'not_charged'),
    is_test BOOLEAN NOT NULL DEFAULT TRUE CHECK (is_test),
    special_requests VARCHAR(500) NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (
      (
        reservation_type = 'accommodation'
        AND property_id IS NOT NULL AND destination_id IS NULL
        AND check_in IS NOT NULL AND check_out > check_in AND visit_date IS NULL
        AND units BETWEEN 1 AND 100
      ) OR (
        reservation_type = 'destination_visit'
        AND property_id IS NULL AND destination_id IS NOT NULL
        AND check_in IS NULL AND check_out IS NULL AND visit_date IS NOT NULL
        AND units = 0
      )
    )
  );
  ALTER TABLE properties ADD COLUMN IF NOT EXISTS room_types JSONB NOT NULL DEFAULT '[]'::jsonb;
  ALTER TABLE properties ADD COLUMN IF NOT EXISTS manager_id UUID REFERENCES users(id) ON DELETE SET NULL;
  ALTER TABLE properties ADD COLUMN IF NOT EXISTS orange_money_number VARCHAR(20) NOT NULL DEFAULT '';
  ALTER TABLE properties ADD COLUMN IF NOT EXISTS afrimoney_number VARCHAR(20) NOT NULL DEFAULT '';
  CREATE INDEX IF NOT EXISTS properties_manager_idx ON properties (manager_id);

  ALTER TABLE travel_reservations ADD COLUMN IF NOT EXISTS room_type_id UUID;
  ALTER TABLE travel_reservations ADD COLUMN IF NOT EXISTS room_name VARCHAR(60) NOT NULL DEFAULT '';
  ALTER TABLE travel_reservations ADD COLUMN IF NOT EXISTS bed_type VARCHAR(16) NOT NULL DEFAULT '';
  ALTER TABLE travel_reservations ADD COLUMN IF NOT EXISTS decided_by UUID REFERENCES users(id) ON DELETE SET NULL;
  ALTER TABLE travel_reservations ADD COLUMN IF NOT EXISTS decided_at TIMESTAMPTZ;
  ALTER TABLE travel_reservations ADD COLUMN IF NOT EXISTS decision_note VARCHAR(500) NOT NULL DEFAULT '';
  ALTER TABLE travel_reservations DROP CONSTRAINT IF EXISTS travel_reservations_is_test_check;
  ALTER TABLE travel_reservations ALTER COLUMN status SET DEFAULT 'pending';
  ALTER TABLE travel_reservations DROP CONSTRAINT IF EXISTS travel_reservations_status_check;
  ALTER TABLE travel_reservations ADD CONSTRAINT travel_reservations_status_check
    CHECK (status IN ('pending', 'confirmed', 'rejected', 'cancelled'));
  ALTER TABLE travel_reservations ADD COLUMN IF NOT EXISTS payment_method VARCHAR(24) NOT NULL DEFAULT '';
  ALTER TABLE travel_reservations ADD COLUMN IF NOT EXISTS payment_reference VARCHAR(60) NOT NULL DEFAULT '';
  ALTER TABLE travel_reservations ADD COLUMN IF NOT EXISTS payment_recorded_by UUID REFERENCES users(id) ON DELETE SET NULL;
  ALTER TABLE travel_reservations ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ;
  ALTER TABLE travel_reservations DROP CONSTRAINT IF EXISTS travel_reservations_payment_status_check;
  ALTER TABLE travel_reservations ADD CONSTRAINT travel_reservations_payment_status_check
    CHECK (payment_status IN ('not_charged', 'submitted', 'paid', 'refunded'));
  ALTER TABLE travel_reservations ADD COLUMN IF NOT EXISTS payment_note VARCHAR(500) NOT NULL DEFAULT '';
  CREATE TABLE IF NOT EXISTS payment_proofs (
    reservation_id UUID PRIMARY KEY REFERENCES travel_reservations(id) ON DELETE CASCADE,
    mime_type VARCHAR(20) NOT NULL,
    image BYTEA NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE UNIQUE INDEX IF NOT EXISTS travel_reservations_transaction_idx
    ON travel_reservations (payment_method, payment_reference)
    WHERE payment_method IN ('orange_money', 'afrimoney');
  CREATE INDEX IF NOT EXISTS travel_reservations_held_rooms_idx
    ON travel_reservations (property_id, check_in, check_out)
    WHERE status IN ('pending', 'confirmed');

  CREATE INDEX IF NOT EXISTS travel_reservations_tourist_idx
    ON travel_reservations (tourist_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS travel_reservations_property_dates_idx
    ON travel_reservations (property_id, check_in, check_out)
    WHERE status = 'confirmed';
  CREATE INDEX IF NOT EXISTS travel_reservations_destination_date_idx
    ON travel_reservations (destination_id, visit_date)
    WHERE status = 'confirmed';

  DO $$
  BEGIN
    IF to_regclass('public.admins') IS NOT NULL THEN
      EXECUTE $migration$
        INSERT INTO users (id, name, email, password_hash, role, status)
        SELECT id, name, email, password_hash,
          CASE WHEN is_owner THEN 'super_admin' ELSE 'tourism_authority_admin' END,
          'active'
        FROM admins
        ON CONFLICT (id) DO NOTHING
      $migration$;
    END IF;

    IF to_regclass('public.admin_sessions') IS NOT NULL THEN
      EXECUTE $migration$
        INSERT INTO user_sessions (id, user_id, token_hash, expires_at, created_at)
        SELECT sessions.id, sessions.admin_id, sessions.token_hash, sessions.expires_at, sessions.created_at
        FROM admin_sessions AS sessions
        INNER JOIN users ON users.id = sessions.admin_id
        ON CONFLICT (id) DO NOTHING
      $migration$;
    END IF;

    IF to_regclass('public.admin_invitations') IS NOT NULL THEN
      EXECUTE $migration$
        INSERT INTO user_invitations (
          id, email, token_hash, role, invited_by, expires_at, accepted_at, created_at, updated_at
        )
        SELECT invites.id, invites.email, invites.token_hash, 'tourism_authority_admin',
          invites.invited_by, invites.expires_at, invites.accepted_at, invites.created_at, invites.updated_at
        FROM admin_invitations AS invites
        INNER JOIN users ON users.id = invites.invited_by
        ON CONFLICT (id) DO NOTHING
      $migration$;
    END IF;
  END $$;
  UPDATE user_invitations invitations
  SET accepted_user_id = invited_user.id
  FROM users invited_user
  WHERE invitations.accepted_at IS NOT NULL
    AND invitations.accepted_user_id IS NULL
    AND invited_user.email = invitations.email
    AND invited_user.role = invitations.role
    AND EXISTS (
      SELECT 1 FROM audit_logs
      WHERE audit_logs.actor_id = invited_user.id
        AND audit_logs.action = 'account.invitation_accepted'
        AND audit_logs.details ->> 'invitedBy' = invitations.invited_by::text
    );
`;

function getPool() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("Set DATABASE_URL in client/.env.local to enable admin data.");
  }

  if (!globalForPostgres.tourSalonePostgres) {
    globalForPostgres.tourSalonePostgres = {
      pool: new Pool({
        connectionString,
        ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: true } : undefined,
        max: 10,
        connectionTimeoutMillis: 10000,
        idleTimeoutMillis: 30000,
      }),
      schemaPromise: null,
    };
  }

  return globalForPostgres.tourSalonePostgres;
}

export async function connectToPostgres() {
  const database = getPool();
  if (!database.schemaPromise) {
    database.schemaPromise = database.pool.query(schemaSql).catch((error) => {
      database.schemaPromise = null;
      throw error;
    });
  }
  await database.schemaPromise;
  return database.pool;
}

export function isPostgresConfigured() {
  return Boolean(process.env.DATABASE_URL);
}

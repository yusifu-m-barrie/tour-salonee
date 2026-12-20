import { stays as previewStays } from "../data/stays.js";
import { connectToPostgres, isPostgresConfigured } from "./postgres.js";
import { nightsBetween } from "./travel-reservations.js";

export function serializeProperty(property) {
  const record = property;
  const images = (record.images || []).map((image) => ({
    url: image.url,
    alt: image.alt || record.name,
  }));
  const firstImage = images[0];

  return {
    id: record.slug,
    adminId: record.id ? String(record.id) : undefined,
    name: record.name,
    location: record.location,
    city: record.city,
    category: record.category,
    price: Number(record.price),
    currency: record.currency,
    rating: record.rating === null || record.rating === undefined ? undefined : Number(record.rating),
    reviews: record.reviews || 0,
    images,
    image: firstImage?.url || "",
    imageAlt: firstImage?.alt || record.name,
    description: record.description,
    amenities: record.amenities || [],
    maxGuests: record.max_guests ?? undefined,
    inventoryUnits: Number(record.inventory_units || 1),
    availableUnits: record.reserved_units === undefined ? undefined : Number(record.inventory_units || 1) - Number(record.reserved_units),
    checkInFrom: record.check_in_from || "",
    checkOutBy: record.check_out_by || "",
    cancellationPolicy: record.cancellation_policy || "",
    featured: Boolean(record.featured),
    status: record.status,
    createdAt: record.created_at,
    updatedAt: record.updated_at,
  };
}

/** With valid dates, each stay also says how many of its rooms are still free. */
export async function getPublicStays({ checkIn = "", checkOut = "" } = {}) {
  if (!isPostgresConfigured()) return previewStays;

  const pool = await connectToPostgres();
  const { rows } = nightsBetween(checkIn, checkOut) > 0
    ? await pool.query(
      `SELECT properties.*, (
         SELECT COALESCE(SUM(units), 0)::int FROM travel_reservations
         WHERE property_id = properties.id AND status = 'confirmed'
           AND check_in < $2::date AND check_out > $1::date
       ) AS reserved_units
       FROM properties WHERE status = 'published' ORDER BY featured DESC, name ASC`,
      [checkIn, checkOut],
    )
    : await pool.query("SELECT * FROM properties WHERE status = 'published' ORDER BY featured DESC, name ASC");
  return rows.map(serializeProperty);
}

export async function getPublicStayBySlug(slug) {
  if (!isPostgresConfigured()) {
    return previewStays.find((stay) => stay.id === slug) || null;
  }

  const pool = await connectToPostgres();
  const { rows } = await pool.query(
    "SELECT * FROM properties WHERE slug = $1 AND status = $2 LIMIT 1",
    [slug, "published"],
  );
  const property = rows[0];
  return property ? serializeProperty(property) : null;
}

export const propertyDatabaseIsConfigured = isPostgresConfigured();

export function validatePropertyInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { error: "Provide property details." };
  }

  const name = typeof input.name === "string" ? input.name.trim() : "";
  const slug = typeof input.slug === "string" ? input.slug.trim().toLowerCase() : "";
  const location = typeof input.location === "string" ? input.location.trim() : "";
  const city = typeof input.city === "string" ? input.city.trim() : "";
  const description = typeof input.description === "string" ? input.description.trim() : "";
  const categories = ["Hotels", "Beach stays", "Boutique hotels", "Island escapes", "Nature stays", "Guest houses", "Apartments"];

  if (name.length < 2 || name.length > 100) return { error: "Property name must be 2–100 characters." };
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 90) {
    return { error: "Use a URL-friendly slug with lowercase letters, numbers and hyphens." };
  }
  if (!location || location.length > 160) return { error: "Add an area or address (up to 160 characters)." };
  if (!city || city.length > 80) return { error: "Add a town or destination (up to 80 characters)." };
  if (!categories.includes(input.category)) return { error: "Choose a valid property type." };
  if (description.length < 20 || description.length > 3000) {
    return { error: "Description must be 20–3,000 characters." };
  }

  const price = Number(input.price);
  if (!Number.isFinite(price) || price < 0 || price > 1000000000) {
    return { error: "Enter a valid nightly price." };
  }

  const currencies = ["SLE", "USD", "EUR", "GBP"];
  if (!currencies.includes(input.currency)) return { error: "Choose a supported currency." };

  const rating = input.rating === "" || input.rating === null || input.rating === undefined
    ? null
    : Number(input.rating);
  if (rating !== null && (!Number.isFinite(rating) || rating < 0 || rating > 5)) {
    return { error: "Guest score must be between 0 and 5." };
  }

  const reviews = input.reviews === "" || input.reviews === null || input.reviews === undefined
    ? 0
    : Number(input.reviews);
  if (!Number.isInteger(reviews) || reviews < 0 || reviews > 10000000) {
    return { error: "Guest review count must be a non-negative whole number." };
  }

  if (!Array.isArray(input.images) || input.images.length < 1 || input.images.length > 50) {
    return { error: "Add between 1 and 50 property photos." };
  }
  const images = input.images.map((image) => ({
    url: typeof image?.url === "string" ? image.url.trim() : "",
    alt: typeof image?.alt === "string" ? image.alt.trim() : "",
  }));
  if (images.some((image) => !isAllowedImageUrl(image.url))) {
    return { error: "Add between 1 and 50 valid photo URLs beginning with http:// or https://." };
  }
  if (images.some((image) => image.alt.length > 160)) {
    return { error: "Photo descriptions must be 160 characters or fewer." };
  }

  const amenities = Array.isArray(input.amenities)
    ? [...new Set(input.amenities
        .filter((amenity) => typeof amenity === "string")
        .map((amenity) => amenity.trim())
        .filter(Boolean))]
    : [];
  if (amenities.length > 40 || amenities.some((amenity) => amenity.length > 60)) {
    return { error: "Add up to 40 amenities, each no longer than 60 characters." };
  }

  const maxGuests = input.maxGuests === "" || input.maxGuests === null || input.maxGuests === undefined
    ? null
    : Number(input.maxGuests);
  if (maxGuests !== null && (!Number.isInteger(maxGuests) || maxGuests < 1 || maxGuests > 100)) {
    return { error: "Maximum guests must be a whole number between 1 and 100." };
  }
  const inventoryUnits = input.inventoryUnits === "" || input.inventoryUnits === null || input.inventoryUnits === undefined
    ? 1
    : Number(input.inventoryUnits);
  if (!Number.isInteger(inventoryUnits) || inventoryUnits < 1 || inventoryUnits > 100) {
    return { error: "Available rooms or accommodation units must be between 1 and 100." };
  }

  if (input.status !== "draft" && input.status !== "published") {
    return { error: "Choose draft or published status." };
  }

  const checkInFrom = typeof input.checkInFrom === "string" ? input.checkInFrom.trim() : "";
  const checkOutBy = typeof input.checkOutBy === "string" ? input.checkOutBy.trim() : "";
  const cancellationPolicy = typeof input.cancellationPolicy === "string"
    ? input.cancellationPolicy.trim()
    : "";
  if (checkInFrom.length > 20 || checkOutBy.length > 20 || cancellationPolicy.length > 500) {
    return { error: "Check-in, check-out or cancellation information is too long." };
  }
  const validCheckIn = !checkInFrom
    || /^([01]\d|2[0-3]):[0-5]\d$/.test(checkInFrom)
    || isValidLocalDateTime(checkInFrom);
  const validCheckOut = !checkOutBy
    || /^([01]\d|2[0-3]):[0-5]\d$/.test(checkOutBy)
    || isValidLocalDateTime(checkOutBy);
  if (!validCheckIn || !validCheckOut) {
    return { error: "Choose a valid check-in and check-out date and time." };
  }

  return {
    data: {
      name,
      slug,
      location,
      city,
      category: input.category,
      description,
      price,
      currency: input.currency,
      rating,
      reviews,
      images: images.map((image) => ({ ...image, alt: image.alt || name })),
      amenities,
      maxGuests,
      inventoryUnits,
      checkInFrom,
      checkOutBy,
      cancellationPolicy,
      featured: input.featured === true,
      status: input.status,
    },
  };
}

function isValidLocalDateTime(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  if (!match) return false;
  const [, year, month, day, hour, minute] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute)));
  return date.getUTCFullYear() === Number(year)
    && date.getUTCMonth() === Number(month) - 1
    && date.getUTCDate() === Number(day);
}

function isAllowedImageUrl(value) {
  if (!value || value.length > 2048) return false;
  try {
    const url = new URL(value, "http://tour-salone.local");
    if (url.origin === "http://tour-salone.local") {
      return /^\/(?:api\/property-photos\/[0-9a-f-]{36}\.(?:jpg|png|webp|gif)|places\/[a-z0-9-]+\.webp)$/i.test(url.pathname)
        && !url.search
        && !url.hash;
    }
    return ["https:", "http:"].includes(url.protocol);
  } catch {
    return false;
  }
}

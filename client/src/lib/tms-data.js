import { PLACE_CATEGORIES } from "../data/places.js";

const currencies = ["SLE", "USD", "EUR", "GBP"];
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function optionalImageUrl(value) {
  if (!value) return true;
  if (typeof value !== "string" || value.length > 2048) return false;
  if (/^\/api\/property-photos\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(?:jpg|png|webp|gif)$/i.test(value)) {
    return true;
  }
  if (/^\/places\/[a-z0-9-]+\.webp$/.test(value)) return true;
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

function validateImages(input, label) {
  if (input === undefined) return { data: [] };
  if (!Array.isArray(input) || input.length > 50) {
    return { error: `${label} can include up to 50 photos.` };
  }
  const images = input.map((image) => ({
    url: typeof image?.url === "string" ? image.url.trim() : "",
    alt: typeof image?.alt === "string" ? image.alt.trim() : "",
  }));
  if (images.some((image) => !image.url || !optionalImageUrl(image.url))) {
    return { error: `${label} must use a valid http:// or https:// photo URL.` };
  }
  if (images.some((image) => image.alt.length > 160)) {
    return { error: "Photo descriptions must be 160 characters or fewer." };
  }
  return { data: images };
}

export function isUuid(value) {
  return typeof value === "string" && uuidPattern.test(value);
}

export function serializeDestination(row) {
  return {
    id: String(row.id),
    name: row.name,
    slug: row.slug,
    district: row.district,
    category: row.category,
    description: row.description,
    imageUrl: row.image_url || "",
    images: Array.isArray(row.images) && row.images.length
      ? row.images
      : row.image_url
        ? [{ url: row.image_url, alt: row.name }]
        : [],
    status: row.status,
    featured: Boolean(row.featured),
    visits: Number(row.visits || 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function validateDestinationInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { error: "Provide destination details." };
  }

  const name = typeof input.name === "string" ? input.name.trim() : "";
  const slug = typeof input.slug === "string" ? input.slug.trim().toLowerCase() : "";
  const district = typeof input.district === "string" ? input.district.trim() : "";
  const description = typeof input.description === "string" ? input.description.trim() : "";
  const imageUrl = typeof input.imageUrl === "string" ? input.imageUrl.trim() : "";
  const category = input.category ?? "culture";
  const status = input.status;

  if (!Object.hasOwn(PLACE_CATEGORIES, category)) return { error: "Choose a type of place." };
  if (name.length < 2 || name.length > 120) return { error: "Destination name must be 2–120 characters." };
  if (!slugPattern.test(slug) || slug.length > 120) return { error: "Use a lowercase, URL-friendly destination slug." };
  if (district.length < 2 || district.length > 100) return { error: "Enter the district for this destination." };
  if (description.length < 20 || description.length > 3000) return { error: "Description must be 20–3,000 characters." };
  if (!optionalImageUrl(imageUrl)) return { error: "Enter a valid image URL." };
  const imageResult = validateImages(input.images, "Destination");
  if (imageResult.error) return imageResult;
  const images = imageResult.data.length
    ? imageResult.data
    : imageUrl
      ? [{ url: imageUrl, alt: name }]
      : [];
  const coverImageUrl = images[0]?.url || imageUrl;
  if (status !== "draft" && status !== "published") return { error: "Choose draft or published status." };

  return { data: { name, slug, district, category, description, imageUrl: coverImageUrl, images, status, featured: input.featured === true } };
}

export function serializePackage(row) {
  return {
    id: String(row.id),
    providerId: String(row.provider_id),
    destinationId: String(row.destination_id),
    providerName: row.provider_name || "",
    providerRole: row.provider_role || "",
    destinationName: row.destination_name || "",
    district: row.district || "",
    title: row.title,
    slug: row.slug,
    description: row.description,
    durationDays: Number(row.duration_days),
    maxGroupSize: Number(row.max_group_size),
    price: Number(row.price),
    currency: row.currency,
    startLocation: row.start_location,
    images: row.images || [],
    includes: row.includes || [],
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function validatePackageInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { error: "Provide package details." };
  }

  const destinationId = typeof input.destinationId === "string" ? input.destinationId : "";
  const title = typeof input.title === "string" ? input.title.trim() : "";
  const slug = typeof input.slug === "string" ? input.slug.trim().toLowerCase() : "";
  const description = typeof input.description === "string" ? input.description.trim() : "";
  const durationDays = Number(input.durationDays);
  const maxGroupSize = Number(input.maxGroupSize);
  const price = Number(input.price);
  const currency = input.currency;
  const startLocation = typeof input.startLocation === "string" ? input.startLocation.trim() : "";
  const status = input.status;
  const imageResult = validateImages(input.images, "Tour package");
  if (imageResult.error) return imageResult;
  const includes = Array.isArray(input.includes)
    ? [...new Set(input.includes.filter((item) => typeof item === "string").map((item) => item.trim()).filter(Boolean))]
    : [];

  if (!isUuid(destinationId)) return { error: "Choose a valid destination." };
  if (title.length < 3 || title.length > 140) return { error: "Package title must be 3–140 characters." };
  if (!slugPattern.test(slug) || slug.length > 140) return { error: "Use a lowercase, URL-friendly package slug." };
  if (description.length < 20 || description.length > 3000) return { error: "Description must be 20–3,000 characters." };
  if (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 30) return { error: "Duration must be between 1 and 30 days." };
  if (!Number.isInteger(maxGroupSize) || maxGroupSize < 1 || maxGroupSize > 100) return { error: "Group size must be between 1 and 100." };
  if (!Number.isFinite(price) || price < 0 || price > 1000000000) return { error: "Enter a valid package price." };
  if (!currencies.includes(currency)) return { error: "Choose a supported currency." };
  if (startLocation.length < 2 || startLocation.length > 160) return { error: "Enter a package start location." };
  if (includes.length > 20 || includes.some((item) => item.length > 100)) return { error: "List up to 20 included items, each 100 characters or fewer." };
  if (status !== "draft" && status !== "published") return { error: "Choose draft or published status." };

  return {
    data: {
      destinationId,
      title,
      slug,
      description,
      durationDays,
      maxGroupSize,
      price,
      currency,
      startLocation,
      images: imageResult.data,
      includes,
      status,
    },
  };
}

export function validateBookingInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { error: "Provide booking details." };
  }

  const packageId = typeof input.packageId === "string" ? input.packageId : "";
  const tourDate = typeof input.tourDate === "string" ? input.tourDate : "";
  const parsedTourDate = /^\d{4}-\d{2}-\d{2}$/.test(tourDate)
    ? new Date(`${tourDate}T00:00:00.000Z`)
    : null;
  const participants = Number(input.participants);
  const visitorOrigin = input.visitorOrigin;
  const specialRequests = typeof input.specialRequests === "string" ? input.specialRequests.trim() : "";

  if (!isUuid(packageId)) return { error: "Choose a valid tour package." };
  if (!parsedTourDate || Number.isNaN(parsedTourDate.getTime()) || parsedTourDate.toISOString().slice(0, 10) !== tourDate) {
    return { error: "Choose a valid tour date." };
  }
  if (tourDate < new Date().toISOString().slice(0, 10)) return { error: "Choose a date that has not passed." };
  if (!Number.isInteger(participants) || participants < 1 || participants > 100) {
    return { error: "Number of travellers must be between 1 and 100." };
  }
  if (visitorOrigin !== "domestic" && visitorOrigin !== "international") {
    return { error: "Choose whether this booking is domestic or international." };
  }
  if (specialRequests.length > 1000) return { error: "Special requests must be 1,000 characters or fewer." };

  return { data: { packageId, tourDate, participants, visitorOrigin, specialRequests } };
}

export function validateReviewInput(input) {
  const rating = Number(input?.rating);
  const comment = typeof input?.comment === "string" ? input.comment.trim() : "";
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { error: "Choose a rating from 1 to 5." };
  if (comment.length > 1000) return { error: "Review must be 1,000 characters or fewer." };
  return { data: { rating, comment } };
}

export function validatePaymentInput(input) {
  const status = input?.status;
  const method = typeof input?.method === "string" ? input.method.trim() : "";
  const reference = typeof input?.reference === "string" ? input.reference.trim() : "";
  if (status !== "paid" && status !== "refunded") return { error: "Choose a valid payment ledger status." };
  if (status === "paid" && !["cash", "mobile_money", "bank_transfer", "other"].includes(method)) {
    return { error: "Choose a payment method." };
  }
  if (method.length > 24 || reference.length > 120) return { error: "Payment method or reference is too long." };
  return { data: { status, method, reference } };
}

export { currencies as SUPPORTED_CURRENCIES };

const IGNORED_WORDS = new Set(["a", "an", "and", "around", "at", "in", "near", "of", "on", "the", "to", "sierra", "leone", "salone"]);

/** Lower case, no accents or punctuation, and one spelling for "River No. 2". */
export function normalizeSearch(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(?:no|number) ?(?:2|two)\b/g, "number two")
    .replace(/\bbeaches\b/g, "beach")
    .replace(/\bislands\b/g, "island")
    .replace(/\bhotels\b/g, "hotel")
    .trim();
}

/** True when every meaningful word of the query appears somewhere in the fields. */
export function matchesSearch(query, fields) {
  const words = normalizeSearch(query).split(" ").filter((word) => word && !IGNORED_WORDS.has(word));
  if (!words.length) return true;
  const text = normalizeSearch(fields.filter(Boolean).join(" "));
  return words.every((word) => text.includes(word));
}

// Different wordings that the admin form and older listings use for the same thing.
const AMENITY_ALIASES = {
  "Free cancellation": [],
  Breakfast: ["breakfast"],
  Pool: ["pool", "swimming pool"],
  Parking: ["parking", "free parking"],
  "Beach access": ["beach access", "beachfront"],
};
export const POPULAR_FILTERS = Object.keys(AMENITY_ALIASES);

export function isPopularAmenity(amenity) {
  return Object.values(AMENITY_ALIASES).some((names) => names.includes(amenity.toLowerCase()));
}

export function stayHasAmenity(stay, amenity) {
  if (amenity === "Free cancellation") return /free.*cancel|cancel.*free/i.test(stay.cancellationPolicy || "");
  const names = AMENITY_ALIASES[amenity] || [amenity.toLowerCase()];
  return (stay.amenities || []).some((item) => names.includes(item.toLowerCase()));
}

export function filterStays(stays, filters) {
  const {
    destination = "", category = "", minPrice = "", maxPrice = "", currency = "", minimumRating = 0,
    amenities = [], guests = 1, rooms = 1, savedIds = null, sortBy = "recommended",
  } = filters;
  const hasBudget = minPrice !== "" || maxPrice !== "";

  const results = stays.filter((stay) => {
    if (!matchesSearch(destination, [stay.name, stay.city, stay.location, stay.category, stay.description])) return false;
    if (category && stay.category !== category) return false;
    if (hasBudget) {
      if (!(stay.price > 0) || (stay.currency || "USD") !== currency) return false;
      if (minPrice !== "" && stay.price < Number(minPrice)) return false;
      if (maxPrice !== "" && stay.price > Number(maxPrice)) return false;
    }
    if (minimumRating && (stay.rating || 0) < minimumRating) return false;
    if (!amenities.every((amenity) => stayHasAmenity(stay, amenity))) return false;
    if (stay.maxGuests && guests > stay.maxGuests * rooms) return false;
    // Listings without a rate cannot be reserved online, so their rooms are not tracked.
    if (stay.price > 0 && stay.availableUnits !== undefined && stay.availableUnits < rooms) return false;
    return !savedIds || savedIds.includes(stay.id);
  });

  const byName = (first, second) => first.name.localeCompare(second.name);
  // Listings without a rate go last when sorting by price.
  const price = (stay, missing) => (stay.price > 0 ? stay.price : missing);
  return results.sort((first, second) => {
    if (sortBy === "price-low") return price(first, Number.MAX_VALUE) - price(second, Number.MAX_VALUE) || byName(first, second);
    if (sortBy === "price-high") return price(second, -1) - price(first, -1) || byName(first, second);
    if (sortBy === "rating") return (second.rating || 0) - (first.rating || 0) || byName(first, second);
    return Number(second.featured) - Number(first.featured) || byName(first, second);
  });
}

export function filterPlaces(places, { query = "", category = "", district = "" } = {}) {
  return places.filter((place) => (
    (!category || place.category === category)
    && (!district || place.district === district)
    && matchesSearch(query, [place.name, place.district, place.category, place.description])
  ));
}

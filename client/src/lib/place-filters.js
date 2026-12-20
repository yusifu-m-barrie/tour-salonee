import { PLACE_CATEGORIES } from "../data/places.js";

/** Reads the filters that the places pages keep in the address. */
export function placeFilters(query) {
  const text = (value) => (typeof value === "string" ? value.slice(0, 100) : "");
  const type = text(query?.type);
  return {
    initialQuery: text(query?.q),
    initialDistrict: text(query?.district),
    initialType: Object.hasOwn(PLACE_CATEGORIES, type) ? type : "",
  };
}

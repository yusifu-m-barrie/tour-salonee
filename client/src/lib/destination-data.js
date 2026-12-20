import { places } from "../data/places.js";
import { connectToPostgres, isPostgresConfigured } from "./postgres.js";
import { serializeDestination } from "./tms-data.js";

// What to type into the stay search to find somewhere close to each place.
const STAY_SEARCH = {
  "tokeh-beach": "Tokeh",
  "river-number-two-beach": "Tokeh",
  "bureh-beach": "Tokeh",
  "kent-beach": "Banana Islands",
  "banana-islands": "Banana Islands",
};
const withStaySearch = (place) => ({ ...place, staySearch: STAY_SEARCH[place.slug] || "Freetown" });

export async function getPublishedDestinations() {
  if (!isPostgresConfigured()) return places.map(withStaySearch);

  const pool = await connectToPostgres();
  const { rows } = await pool.query(
    "SELECT * FROM destinations WHERE status = 'published' ORDER BY featured DESC, name ASC",
  );
  return rows.map((row) => withStaySearch(serializeDestination(row)));
}

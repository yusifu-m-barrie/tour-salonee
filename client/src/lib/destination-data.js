import { connectToPostgres, isPostgresConfigured } from "./postgres.js";
import { serializeDestination } from "./tms-data.js";

export async function getPublishedDestinations() {
  if (!isPostgresConfigured()) return [];

  const pool = await connectToPostgres();
  const { rows } = await pool.query(
    `SELECT destinations.*, COUNT(trip_checkins.id)::int AS visits
     FROM destinations
     LEFT JOIN trip_checkins ON trip_checkins.destination_id = destinations.id
     WHERE destinations.status = 'published'
     GROUP BY destinations.id
     ORDER BY destinations.featured DESC, destinations.name ASC`,
  );
  return rows.map(serializeDestination);
}

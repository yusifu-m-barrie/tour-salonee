/**
 * Adds the places and hotels in src/data/places.js to the database.
 * Safe to run again: anything already there is left alone, so edits made in the dashboards are kept.
 *
 * Run from the client folder:  npm run seed:places
 */
import { randomUUID } from "node:crypto";
import { hotels, places } from "../src/data/places.js";
import { connectToPostgres } from "../src/lib/postgres.js";
import { validatePropertyInput } from "../src/lib/property-data.js";
import { validateDestinationInput } from "../src/lib/tms-data.js";

const pool = await connectToPostgres();
const client = await pool.connect();
let added = 0;
try {
  await client.query("BEGIN");
  for (const place of places) {
    const { data, error } = validateDestinationInput({ ...place, status: "published" });
    if (error) throw new Error(`${place.name}: ${error}`);
    const { rowCount } = await client.query(
      `INSERT INTO destinations (id, name, slug, district, category, description, image_url, images, status, featured)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10)
       ON CONFLICT (slug) DO NOTHING`,
      [randomUUID(), data.name, data.slug, data.district, data.category, data.description, data.imageUrl, JSON.stringify(data.images), data.status, data.featured],
    );
    added += rowCount;
  }
  for (const hotel of hotels) {
    const { data, error } = validatePropertyInput({ ...hotel, price: 0, currency: "SLE", status: "published" });
    if (error) throw new Error(`${hotel.name}: ${error}`);
    const { rowCount } = await client.query(
      `INSERT INTO properties (id, slug, name, location, city, category, description, price, currency, images, amenities, featured, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11::jsonb, $12, $13)
       ON CONFLICT (slug) DO NOTHING`,
      [randomUUID(), data.slug, data.name, data.location, data.city, data.category, data.description, data.price, data.currency, JSON.stringify(data.images), JSON.stringify(data.amenities), data.featured, data.status],
    );
    added += rowCount;
  }
  await client.query("COMMIT");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  client.release();
  await pool.end();
}
console.log(`${added} added, ${places.length + hotels.length - added} already there.`);

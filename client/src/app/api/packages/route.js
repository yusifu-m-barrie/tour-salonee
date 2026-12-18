import { NextResponse } from "next/server";
import { connectToPostgres, isPostgresConfigured } from "../../../lib/postgres";
import { serializePackage } from "../../../lib/tms-data";

export async function GET() {
  if (!isPostgresConfigured()) return NextResponse.json({ error: "Tour packages are unavailable until PostgreSQL is configured." }, { status: 503 });

  try {
    const pool = await connectToPostgres();
    const { rows } = await pool.query(
      `SELECT packages.*, destinations.name AS destination_name, destinations.district,
              users.name AS provider_name, users.role AS provider_role
       FROM tour_packages AS packages
       INNER JOIN destinations ON destinations.id = packages.destination_id
       INNER JOIN users ON users.id = packages.provider_id
       WHERE packages.status = 'published'
         AND destinations.status = 'published'
         AND users.status = 'active'
       ORDER BY destinations.featured DESC, packages.created_at DESC
       LIMIT 100`,
    );
    return NextResponse.json({ packages: rows.map(serializePackage) });
  } catch (error) {
    console.error("Public package list failed:", error.name);
    return NextResponse.json({ error: "Could not load tour packages." }, { status: 503 });
  }
}

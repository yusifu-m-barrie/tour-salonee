import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getUserFromRequest, isSameOriginRequest } from "../../../../lib/admin-auth";
import { isProviderAccessRole } from "../../../../lib/access-control";
import { connectToPostgres, isPostgresConfigured } from "../../../../lib/postgres";
import { serializePackage, validatePackageInput } from "../../../../lib/tms-data";

async function getProvider(request) {
  const user = await getUserFromRequest(request);
  if (!user || user.status !== "active" || !isProviderAccessRole(user.role)) return null;
  return user;
}

export async function GET(request) {
  if (!isPostgresConfigured()) return NextResponse.json({ error: "Package management is unavailable." }, { status: 503 });
  try {
    const provider = await getProvider(request);
    if (!provider) return NextResponse.json({ error: "Sign in with an approved provider account." }, { status: 403 });
    const pool = await connectToPostgres();
    const { rows } = await pool.query(
      `SELECT packages.*, destinations.name AS destination_name, destinations.district,
              users.name AS provider_name, users.role AS provider_role
       FROM tour_packages AS packages
       INNER JOIN destinations ON destinations.id = packages.destination_id
       INNER JOIN users ON users.id = packages.provider_id
       WHERE packages.provider_id = $1
       ORDER BY packages.updated_at DESC`,
      [provider.id],
    );
    return NextResponse.json({ packages: rows.map(serializePackage) });
  } catch (error) {
    console.error("Provider package list failed:", error.name);
    return NextResponse.json({ error: "Could not load your packages." }, { status: 503 });
  }
}

export async function POST(request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  if (!isPostgresConfigured()) return NextResponse.json({ error: "Package management is unavailable." }, { status: 503 });

  try {
    const provider = await getProvider(request);
    if (!provider) return NextResponse.json({ error: "Sign in with an approved provider account." }, { status: 403 });
    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "The package form contains invalid data." }, { status: 400 });
    }
    const { data, error } = validatePackageInput(body);
    if (error) return NextResponse.json({ error }, { status: 400 });
    const pool = await connectToPostgres();
    const { rows: destinations } = await pool.query(
      "SELECT id FROM destinations WHERE id = $1 AND status = 'published' LIMIT 1",
      [data.destinationId],
    );
    if (!destinations.length) return NextResponse.json({ error: "Choose a published destination." }, { status: 400 });

    const { rows } = await pool.query(
      `INSERT INTO tour_packages (
        id, provider_id, destination_id, title, slug, description, duration_days,
        max_group_size, price, currency, start_location, images, includes, status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13::jsonb, $14)
      RETURNING *`,
      [
        randomUUID(), provider.id, data.destinationId, data.title, data.slug,
        data.description, data.durationDays, data.maxGroupSize, data.price,
        data.currency, data.startLocation, JSON.stringify(data.images),
        JSON.stringify(data.includes), data.status,
      ],
    );
    const packageRow = rows[0];
    const { rows: enriched } = await pool.query(
      `SELECT packages.*, destinations.name AS destination_name, destinations.district,
              users.name AS provider_name, users.role AS provider_role
       FROM tour_packages AS packages
       INNER JOIN destinations ON destinations.id = packages.destination_id
       INNER JOIN users ON users.id = packages.provider_id
       WHERE packages.id = $1`,
      [packageRow.id],
    );
    await pool.query(
      `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, details)
       VALUES ($1, $2, 'package.created', 'tour_package', $3, $4::jsonb)`,
      [randomUUID(), provider.id, packageRow.id, JSON.stringify({ title: data.title, status: data.status })],
    );
    return NextResponse.json({ package: serializePackage(enriched[0]) }, { status: 201 });
  } catch (error) {
    if (error?.code === "23505") return NextResponse.json({ error: "That package URL is already in use in your account." }, { status: 409 });
    console.error("Provider package creation failed:", error.name);
    return NextResponse.json({ error: "Could not save your package." }, { status: 503 });
  }
}

import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getUserFromRequest, isSameOriginRequest } from "../../../../../lib/admin-auth";
import { isProviderAccessRole } from "../../../../../lib/access-control";
import { connectToPostgres, isPostgresConfigured } from "../../../../../lib/postgres";
import { isUuid, serializePackage, validatePackageInput } from "../../../../../lib/tms-data";

async function getProvider(request) {
  const user = await getUserFromRequest(request);
  if (!user || user.status !== "active" || !isProviderAccessRole(user.role)) return null;
  return user;
}

export async function PATCH(request, { params }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  if (!isPostgresConfigured()) return NextResponse.json({ error: "Package management is unavailable." }, { status: 503 });

  try {
    const provider = await getProvider(request);
    if (!provider) return NextResponse.json({ error: "Sign in with an approved provider account." }, { status: 403 });
    const { id } = await params;
    if (!isUuid(id)) return NextResponse.json({ error: "Package was not found." }, { status: 404 });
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
      `UPDATE tour_packages
       SET destination_id = $3, title = $4, slug = $5, description = $6,
           duration_days = $7, max_group_size = $8, price = $9, currency = $10,
           start_location = $11, images = $12::jsonb, includes = $13::jsonb,
           status = $14, updated_at = NOW()
       WHERE id = $1 AND provider_id = $2
       RETURNING id`,
      [
        id, provider.id, data.destinationId, data.title, data.slug, data.description,
        data.durationDays, data.maxGroupSize, data.price, data.currency,
        data.startLocation, JSON.stringify(data.images), JSON.stringify(data.includes), data.status,
      ],
    );
    if (!rows[0]) return NextResponse.json({ error: "Package was not found." }, { status: 404 });
    const { rows: enriched } = await pool.query(
      `SELECT packages.*, destinations.name AS destination_name, destinations.district,
              users.name AS provider_name, users.role AS provider_role
       FROM tour_packages AS packages
       INNER JOIN destinations ON destinations.id = packages.destination_id
       INNER JOIN users ON users.id = packages.provider_id
       WHERE packages.id = $1`,
      [id],
    );
    await pool.query(
      `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, details)
       VALUES ($1, $2, 'package.updated', 'tour_package', $3, $4::jsonb)`,
      [randomUUID(), provider.id, id, JSON.stringify({ title: data.title, status: data.status })],
    );
    return NextResponse.json({ package: serializePackage(enriched[0]) });
  } catch (error) {
    if (error?.code === "23505") return NextResponse.json({ error: "That package URL is already in use in your account." }, { status: 409 });
    console.error("Provider package update failed:", error.name);
    return NextResponse.json({ error: "Could not update your package." }, { status: 503 });
  }
}

export async function DELETE(request, { params }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  if (!isPostgresConfigured()) return NextResponse.json({ error: "Package management is unavailable." }, { status: 503 });

  try {
    const provider = await getProvider(request);
    if (!provider) return NextResponse.json({ error: "Sign in with an approved provider account." }, { status: 403 });
    const { id } = await params;
    if (!isUuid(id)) return NextResponse.json({ error: "Package was not found." }, { status: 404 });
    const pool = await connectToPostgres();
    const { rowCount } = await pool.query(
      "UPDATE tour_packages SET status = 'draft', updated_at = NOW() WHERE id = $1 AND provider_id = $2",
      [id, provider.id],
    );
    if (!rowCount) return NextResponse.json({ error: "Package was not found." }, { status: 404 });
    await pool.query(
      `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id)
       VALUES ($1, $2, 'package.archived', 'tour_package', $3)`,
      [randomUUID(), provider.id, id],
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Provider package archival failed:", error.name);
    return NextResponse.json({ error: "Could not archive this package." }, { status: 503 });
  }
}

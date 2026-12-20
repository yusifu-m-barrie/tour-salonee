import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getUserFromRequest, isSameOriginRequest } from "../../../lib/admin-auth";
import { isAuthorityAccessRole } from "../../../lib/access-control";
import { connectToPostgres, isPostgresConfigured } from "../../../lib/postgres";
import { serializeDestination, validateDestinationInput } from "../../../lib/tms-data";

export async function GET(request) {
  if (!isPostgresConfigured()) {
    return NextResponse.json({ error: "Destinations are unavailable until PostgreSQL is configured." }, { status: 503 });
  }

  try {
    const user = await getUserFromRequest(request);
    const canManage = user?.status === "active" && isAuthorityAccessRole(user.role);
    const pool = await connectToPostgres();
    const { rows } = await pool.query(
      `SELECT destinations.*,
              COUNT(trip_checkins.id)::int AS visits
       FROM destinations
       LEFT JOIN trip_checkins ON trip_checkins.destination_id = destinations.id
       ${canManage ? "" : "WHERE destinations.status = 'published'"}
       GROUP BY destinations.id
       ORDER BY destinations.featured DESC, destinations.name ASC`,
    );
    return NextResponse.json({ destinations: rows.map(serializeDestination) });
  } catch (error) {
    console.error("Destination list failed:", error.name);
    return NextResponse.json({ error: "Could not load destinations." }, { status: 503 });
  }
}

export async function POST(request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  }
  if (!isPostgresConfigured()) {
    return NextResponse.json({ error: "Destination management is unavailable until PostgreSQL is configured." }, { status: 503 });
  }

  try {
    const user = await getUserFromRequest(request);
    if (!user || user.status !== "active") return NextResponse.json({ error: "Sign in with an active authority account." }, { status: 401 });
    if (!isAuthorityAccessRole(user.role)) return NextResponse.json({ error: "You cannot manage destinations." }, { status: 403 });

    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "The destination form contains invalid data." }, { status: 400 });
    }

    const { data, error } = validateDestinationInput(body);
    if (error) return NextResponse.json({ error }, { status: 400 });
    const pool = await connectToPostgres();
    const { rows } = await pool.query(
      `INSERT INTO destinations (id, name, slug, district, description, image_url, images, status, featured, created_by, category)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10, $11)
       RETURNING *, 0::int AS visits`,
      [
        randomUUID(), data.name, data.slug, data.district, data.description,
        data.imageUrl, JSON.stringify(data.images), data.status, data.featured, user.id, data.category,
      ],
    );
    await pool.query(
      `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, details)
       VALUES ($1, $2, 'destination.created', 'destination', $3, $4::jsonb)`,
      [randomUUID(), user.id, rows[0].id, JSON.stringify({ name: data.name, status: data.status })],
    );
    return NextResponse.json({ destination: serializeDestination(rows[0]) }, { status: 201 });
  } catch (error) {
    if (error?.code === "23505") return NextResponse.json({ error: "That destination slug is already in use." }, { status: 409 });
    console.error("Destination creation failed:", error.name);
    return NextResponse.json({ error: "Could not save this destination." }, { status: 503 });
  }
}

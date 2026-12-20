import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getUserFromRequest, isSameOriginRequest } from "../../../../lib/admin-auth";
import { isAuthorityAccessRole } from "../../../../lib/access-control";
import { connectToPostgres, isPostgresConfigured } from "../../../../lib/postgres";
import { isUuid, serializeDestination, validateDestinationInput } from "../../../../lib/tms-data";

export async function PATCH(request, { params }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  if (!isPostgresConfigured()) return NextResponse.json({ error: "Destination management is unavailable." }, { status: 503 });

  try {
    const user = await getUserFromRequest(request);
    if (!user || user.status !== "active") return NextResponse.json({ error: "Sign in with an active authority account." }, { status: 401 });
    if (!isAuthorityAccessRole(user.role)) return NextResponse.json({ error: "You cannot manage destinations." }, { status: 403 });
    const { id } = await params;
    if (!isUuid(id)) return NextResponse.json({ error: "Destination was not found." }, { status: 404 });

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
      `UPDATE destinations
       SET name = $2, slug = $3, district = $4, description = $5, image_url = $6,
           images = $7::jsonb, status = $8, featured = $9, category = $10, updated_at = NOW()
       WHERE id = $1
       RETURNING *, (SELECT COUNT(*)::int FROM trip_checkins WHERE destination_id = destinations.id) AS visits`,
      [id, data.name, data.slug, data.district, data.description, data.imageUrl, JSON.stringify(data.images), data.status, data.featured, data.category],
    );
    if (!rows[0]) return NextResponse.json({ error: "Destination was not found." }, { status: 404 });
    await pool.query(
      `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, details)
       VALUES ($1, $2, 'destination.updated', 'destination', $3, $4::jsonb)`,
      [randomUUID(), user.id, id, JSON.stringify({ name: data.name, status: data.status })],
    );
    return NextResponse.json({ destination: serializeDestination(rows[0]) });
  } catch (error) {
    if (error?.code === "23505") return NextResponse.json({ error: "That destination slug is already in use." }, { status: 409 });
    console.error("Destination update failed:", error.name);
    return NextResponse.json({ error: "Could not update this destination." }, { status: 503 });
  }
}

export async function DELETE(request, { params }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  if (!isPostgresConfigured()) return NextResponse.json({ error: "Destination management is unavailable." }, { status: 503 });

  try {
    const user = await getUserFromRequest(request);
    if (!user || user.status !== "active") return NextResponse.json({ error: "Sign in with an active authority account." }, { status: 401 });
    if (!isAuthorityAccessRole(user.role)) return NextResponse.json({ error: "You cannot manage destinations." }, { status: 403 });
    const { id } = await params;
    if (!isUuid(id)) return NextResponse.json({ error: "Destination was not found." }, { status: 404 });

    const pool = await connectToPostgres();
    const { rowCount } = await pool.query("DELETE FROM destinations WHERE id = $1", [id]);
    if (!rowCount) return NextResponse.json({ error: "Destination was not found." }, { status: 404 });
    await pool.query(
      `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id)
       VALUES ($1, $2, 'destination.deleted', 'destination', $3)`,
      [randomUUID(), user.id, id],
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error?.code === "23503") return NextResponse.json({ error: "This destination has packages or visit history. Unpublish it instead." }, { status: 409 });
    console.error("Destination deletion failed:", error.name);
    return NextResponse.json({ error: "Could not delete this destination." }, { status: 503 });
  }
}

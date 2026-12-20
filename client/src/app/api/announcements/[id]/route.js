import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getUserFromRequest, isSameOriginRequest } from "../../../../lib/admin-auth";
import { isAuthorityAccessRole } from "../../../../lib/access-control";
import { connectToPostgres, isPostgresConfigured } from "../../../../lib/postgres";
import { isUuid } from "../../../../lib/tms-data";

function validateAnnouncement(input) {
  const title = typeof input?.title === "string" ? input.title.trim() : "";
  const body = typeof input?.body === "string" ? input.body.trim() : "";
  const audience = input?.audience;
  const status = input?.status;
  if (title.length < 3 || title.length > 160) return { error: "Announcement title must be 3–160 characters." };
  if (body.length < 10 || body.length > 3000) return { error: "Announcement must be 10–3,000 characters." };
  if (!["all", "tourists", "providers"].includes(audience)) return { error: "Choose a valid announcement audience." };
  if (!["draft", "published"].includes(status)) return { error: "Choose draft or published status." };
  return { data: { title, body, audience, status } };
}

export async function PATCH(request, { params }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  if (!isPostgresConfigured()) return NextResponse.json({ error: "Announcement management is unavailable." }, { status: 503 });
  try {
    const user = await getUserFromRequest(request);
    if (!user || user.status !== "active") return NextResponse.json({ error: "Sign in with an active authority account." }, { status: 401 });
    if (!isAuthorityAccessRole(user.role)) return NextResponse.json({ error: "You cannot edit announcements." }, { status: 403 });
    const { id } = await params;
    if (!isUuid(id)) return NextResponse.json({ error: "Announcement was not found." }, { status: 404 });
    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Provide announcement details." }, { status: 400 });
    }
    const { data, error } = validateAnnouncement(body);
    if (error) return NextResponse.json({ error }, { status: 400 });
    const pool = await connectToPostgres();
    const { rows } = await pool.query(
      `UPDATE announcements
       SET title = $2, body = $3, audience = $4, status = $5::varchar,
           published_at = CASE WHEN $5::varchar = 'published' THEN COALESCE(published_at, NOW()) ELSE NULL END,
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, title, body, audience, status, published_at, created_at`,
      [id, data.title, data.body, data.audience, data.status],
    );
    if (!rows[0]) return NextResponse.json({ error: "Announcement was not found." }, { status: 404 });
    await pool.query(
      `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, details)
       VALUES ($1, $2, 'announcement.updated', 'announcement', $3, $4::jsonb)`,
      [randomUUID(), user.id, id, JSON.stringify({ title: data.title, status: data.status })],
    );
    return NextResponse.json({ announcement: { ...rows[0], id: String(rows[0].id) } });
  } catch (error) {
    console.error("Announcement update failed:", error.name);
    return NextResponse.json({ error: "Could not update the announcement." }, { status: 503 });
  }
}

export async function DELETE(request, { params }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  if (!isPostgresConfigured()) return NextResponse.json({ error: "Announcement management is unavailable." }, { status: 503 });
  try {
    const user = await getUserFromRequest(request);
    if (!user || user.status !== "active") return NextResponse.json({ error: "Sign in with an active authority account." }, { status: 401 });
    if (!isAuthorityAccessRole(user.role)) return NextResponse.json({ error: "You cannot delete announcements." }, { status: 403 });
    const { id } = await params;
    if (!isUuid(id)) return NextResponse.json({ error: "Announcement was not found." }, { status: 404 });
    const pool = await connectToPostgres();
    const { rowCount } = await pool.query("DELETE FROM announcements WHERE id = $1", [id]);
    if (!rowCount) return NextResponse.json({ error: "Announcement was not found." }, { status: 404 });
    await pool.query(
      `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id)
       VALUES ($1, $2, 'announcement.deleted', 'announcement', $3)`,
      [randomUUID(), user.id, id],
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Announcement deletion failed:", error.name);
    return NextResponse.json({ error: "Could not delete the announcement." }, { status: 503 });
  }
}

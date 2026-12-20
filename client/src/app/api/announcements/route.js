import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getUserFromRequest, isSameOriginRequest } from "../../../lib/admin-auth";
import { isAuthorityAccessRole, isProviderAccessRole, USER_ROLES } from "../../../lib/access-control";
import { connectToPostgres, isPostgresConfigured } from "../../../lib/postgres";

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

export async function GET(request) {
  if (!isPostgresConfigured()) return NextResponse.json({ error: "Announcements are unavailable." }, { status: 503 });
  try {
    const user = await getUserFromRequest(request);
    const isAuthority = user?.status === "active" && isAuthorityAccessRole(user.role);
    const isProvider = user?.status === "active" && isProviderAccessRole(user.role);
    const audiences = isAuthority
      ? ["all", "tourists", "providers"]
      : user?.role === USER_ROLES.tourist
        ? ["all", "tourists"]
        : isProvider
          ? ["all", "providers"]
          : ["all"];
    const pool = await connectToPostgres();
    const { rows } = await pool.query(
      `SELECT id, title, body, audience, status, published_at, created_at
       FROM announcements
       WHERE audience = ANY($1::varchar[])
         AND ($2::boolean OR status = 'published')
       ORDER BY COALESCE(published_at, created_at) DESC
       LIMIT 50`,
      [audiences, isAuthority],
    );
    return NextResponse.json({
      announcements: rows.map((row) => ({ ...row, id: String(row.id) })),
    });
  } catch (error) {
    console.error("Announcement list failed:", error.name);
    return NextResponse.json({ error: "Could not load announcements." }, { status: 503 });
  }
}

export async function POST(request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  if (!isPostgresConfigured()) return NextResponse.json({ error: "Announcement management is unavailable." }, { status: 503 });
  try {
    const user = await getUserFromRequest(request);
    if (!user || user.status !== "active") return NextResponse.json({ error: "Sign in with an active authority account." }, { status: 401 });
    if (!isAuthorityAccessRole(user.role)) return NextResponse.json({ error: "You cannot publish announcements." }, { status: 403 });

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
      `INSERT INTO announcements (id, title, body, audience, status, published_at, created_by)
       VALUES ($1, $2, $3, $4, $5::varchar, CASE WHEN $5::varchar = 'published' THEN NOW() ELSE NULL END, $6)
       RETURNING id, title, body, audience, status, published_at, created_at`,
      [randomUUID(), data.title, data.body, data.audience, data.status, user.id],
    );
    const announcement = { ...rows[0], id: String(rows[0].id) };
    await pool.query(
      `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, details)
       VALUES ($1, $2, 'announcement.created', 'announcement', $3, $4::jsonb)`,
      [randomUUID(), user.id, announcement.id, JSON.stringify({ title: data.title, status: data.status })],
    );
    return NextResponse.json({ announcement }, { status: 201 });
  } catch (error) {
    console.error("Announcement creation failed:", error.name);
    return NextResponse.json({ error: "Could not create the announcement." }, { status: 503 });
  }
}

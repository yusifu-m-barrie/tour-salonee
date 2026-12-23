import { NextResponse } from "next/server";
import { getUserFromRequest, isSameOriginRequest } from "../../../lib/admin-auth";
import { connectToPostgres, isPostgresConfigured } from "../../../lib/postgres";
import { isUuid } from "../../../lib/tms-data";

/** The signed-in person's unread notifications, newest first. */
export async function GET(request) {
  if (!isPostgresConfigured()) return NextResponse.json({ error: "Notifications are unavailable." }, { status: 503 });
  try {
    const user = await getUserFromRequest(request);
    if (!user || user.status !== "active") return NextResponse.json({ error: "Sign in to view notifications." }, { status: 401 });
    const pool = await connectToPostgres();
    const { rows } = await pool.query(
      `SELECT id, title, body, created_at, COUNT(*) OVER ()::int AS unread
       FROM notifications WHERE user_id = $1 AND read_at IS NULL
       ORDER BY created_at DESC LIMIT 5`,
      [user.id],
    );
    return NextResponse.json({
      unread: rows[0]?.unread || 0,
      notifications: rows.map((row) => ({ id: String(row.id), title: row.title, body: row.body, createdAt: row.created_at })),
    });
  } catch (error) {
    console.error("Notification list failed:", error.name);
    return NextResponse.json({ error: "Could not load notifications." }, { status: 503 });
  }
}

export async function PATCH(request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  if (!isPostgresConfigured()) return NextResponse.json({ error: "Notifications are unavailable." }, { status: 503 });
  try {
    const user = await getUserFromRequest(request);
    if (!user || user.status !== "active") return NextResponse.json({ error: "Sign in to update notifications." }, { status: 401 });
    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Choose a notification to mark as read." }, { status: 400 });
    }
    const pool = await connectToPostgres();
    if (body?.markAll === true) {
      const { rowCount } = await pool.query(
        "UPDATE notifications SET read_at = NOW() WHERE user_id = $1 AND read_at IS NULL",
        [user.id],
      );
      return NextResponse.json({ updated: rowCount });
    }
    const id = typeof body?.id === "string" ? body.id : "";
    if (!isUuid(id)) return NextResponse.json({ error: "Choose a valid notification." }, { status: 400 });
    const { rowCount } = await pool.query(
      "UPDATE notifications SET read_at = NOW() WHERE id = $1 AND user_id = $2 AND read_at IS NULL",
      [id, user.id],
    );
    return NextResponse.json({ updated: rowCount });
  } catch (error) {
    console.error("Notification update failed:", error.name);
    return NextResponse.json({ error: "Could not update notifications." }, { status: 503 });
  }
}

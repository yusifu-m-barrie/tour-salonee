import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getUserFromRequest, isSameOriginRequest } from "../../../lib/admin-auth";
import { connectToPostgres, isPostgresConfigured } from "../../../lib/postgres";

export async function PATCH(request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  if (!isPostgresConfigured()) return NextResponse.json({ error: "Profile updates are unavailable." }, { status: 503 });
  try {
    const user = await getUserFromRequest(request);
    if (!user || user.status !== "active") return NextResponse.json({ error: "Sign in to update your profile." }, { status: 401 });
    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Provide valid profile details." }, { status: 400 });
    }
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const phone = typeof body?.phone === "string" ? body.phone.trim() : "";
    const country = typeof body?.country === "string" ? body.country.trim() : "";
    const avatarUrl = typeof body?.avatarUrl === "string" ? body.avatarUrl.trim() : "";
    if (name.length < 2 || name.length > 80) return NextResponse.json({ error: "Name must be 2–80 characters." }, { status: 400 });
    if (phone.length > 40 || country.length > 80) return NextResponse.json({ error: "Phone or country information is too long." }, { status: 400 });
    const validAvatar = !avatarUrl
      || /^\/api\/property-photos\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(?:jpg|png|webp|gif)$/i.test(avatarUrl);
    if (!validAvatar) return NextResponse.json({ error: "Upload a valid profile photo." }, { status: 400 });

    const pool = await connectToPostgres();
    const profile = { ...(user.profile || {}), phone, country, avatarUrl };
    const { rows } = await pool.query(
      `UPDATE users SET name = $2, profile = $3::jsonb, updated_at = NOW()
       WHERE id = $1 RETURNING id, name, email, role, status, profile`,
      [user.id, name, JSON.stringify(profile)],
    );
    await pool.query(
      `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, details)
       VALUES ($1, $2, 'profile.updated', 'user', $2, $3::jsonb)`,
      [randomUUID(), user.id, JSON.stringify({ changedFields: ["name", "phone", "country", "avatarUrl"] })],
    );
    const updatedUser = rows[0];
    return NextResponse.json({
      user: {
        id: String(updatedUser.id),
        name: updatedUser.name,
        email: updatedUser.email,
        role: updatedUser.role,
        status: updatedUser.status,
        profile: updatedUser.profile,
      },
    });
  } catch (error) {
    console.error("Profile update failed:", error.name);
    return NextResponse.json({ error: "Could not update your profile." }, { status: 503 });
  }
}

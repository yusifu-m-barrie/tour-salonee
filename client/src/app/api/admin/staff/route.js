import { NextResponse } from "next/server";
import { ROLE_LABELS, USER_ROLES } from "../../../../lib/access-control";
import { getAdminFromRequest } from "../../../../lib/admin-auth";
import { connectToPostgres, isPostgresConfigured } from "../../../../lib/postgres";

export async function GET(request) {
  if (!isPostgresConfigured()) return NextResponse.json({ error: "Admin database is not configured." }, { status: 503 });
  try {
    const admin = await getAdminFromRequest(request);
    if (!admin) return NextResponse.json({ error: "Sign in to manage staff." }, { status: 401 });
    if (!admin.isOwner) return NextResponse.json({ error: "Only the owner can manage staff." }, { status: 403 });

    const pool = await connectToPostgres();
    const { rows } = await pool.query(
      `SELECT users.id, users.name, users.email, users.role, users.status, users.created_at,
              EXISTS (
                SELECT 1 FROM user_invitations invitations
                WHERE invitations.accepted_user_id = users.id
              ) AS invited
       FROM users
       WHERE users.role <> $1
       ORDER BY CASE users.status
         WHEN 'active' THEN 0
         WHEN 'pending' THEN 1
         WHEN 'suspended' THEN 2
         ELSE 3
       END, users.created_at DESC`,
      [USER_ROLES.tourist],
    );
    return NextResponse.json({
      staff: rows.map((user) => ({
        id: String(user.id),
        name: user.name,
        email: user.email,
        role: user.role,
        roleLabel: ROLE_LABELS[user.role] || user.role,
        status: user.status,
        createdAt: user.created_at,
        source: user.invited ? "Invited" : "Registered",
        canManage: user.role !== USER_ROLES.superAdmin && String(user.id) !== admin.id,
      })),
    });
  } catch (error) {
    console.error("Staff directory load failed:", {
      name: error instanceof Error ? error.name : "UnknownError",
      code: error?.code,
      message: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: "Could not load the staff directory." }, { status: 503 });
  }
}

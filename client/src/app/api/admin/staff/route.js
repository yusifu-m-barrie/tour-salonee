import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { PROVIDER_APPLICATION_ROLES, ROLE_LABELS, USER_ROLES } from "../../../../lib/access-control";
import { validateAdminUserInput } from "../../../../lib/account-data";
import { getAdminFromRequest, isSameOriginRequest } from "../../../../lib/admin-auth";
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
              ) AS invited,
              EXISTS (
                SELECT 1 FROM audit_logs
                WHERE audit_logs.entity_id = users.id AND audit_logs.action = 'staff.created'
              ) AS added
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
        source: user.invited ? "Invited" : user.added ? "Added by admin" : "Registered",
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

/** Adds an account for any role except tourist and owner. The person changes the password at first sign-in. */
export async function POST(request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  if (!isPostgresConfigured()) return NextResponse.json({ error: "Admin database is not configured." }, { status: 503 });
  try {
    const admin = await getAdminFromRequest(request);
    if (!admin) return NextResponse.json({ error: "Sign in to add users." }, { status: 401 });
    if (!admin.isOwner) return NextResponse.json({ error: "Only the owner can add users." }, { status: 403 });

    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Provide valid user details." }, { status: 400 });
    }
    const { data, error } = validateAdminUserInput(body);
    if (error) return NextResponse.json({ error }, { status: 400 });

    const passwordHash = await bcrypt.hash(data.password, 12);
    const pool = await connectToPostgres();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query(
        `INSERT INTO users (id, name, email, password_hash, role, status, profile)
         VALUES ($1, $2, $3, $4, $5, 'active', $6::jsonb)
         RETURNING id, name, email, role, status, created_at`,
        [
          randomUUID(), data.name, data.email, passwordHash, data.role,
          JSON.stringify({ phone: data.phone, organizationName: data.organizationName, mustChangePassword: true }),
        ],
      );
      const user = rows[0];
      await client.query("DELETE FROM user_invitations WHERE email = $1 AND accepted_at IS NULL", [data.email]);
      if (PROVIDER_APPLICATION_ROLES.includes(data.role)) {
        await client.query(
          `INSERT INTO provider_applications (
            id, user_id, role, organization_name, phone, application_note, status, reviewed_by, reviewed_at
          ) VALUES ($1, $2, $3, $4, $5, 'Added by the administrator.', 'approved', $6, NOW())`,
          [randomUUID(), user.id, data.role, data.organizationName, data.phone, admin.id],
        );
      }
      await client.query(
        `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, details)
         VALUES ($1, $2, 'staff.created', 'user', $3, $4::jsonb)`,
        [randomUUID(), admin.id, user.id, JSON.stringify({ role: user.role, email: user.email })],
      );
      await client.query("COMMIT");
      return NextResponse.json({
        staff: {
          id: String(user.id),
          name: user.name,
          email: user.email,
          role: user.role,
          roleLabel: ROLE_LABELS[user.role],
          status: user.status,
          createdAt: user.created_at,
          source: "Added by admin",
          canManage: true,
        },
      }, { status: 201 });
    } catch (transactionError) {
      await client.query("ROLLBACK");
      throw transactionError;
    } finally {
      client.release();
    }
  } catch (error) {
    if (error?.code === "23505") return NextResponse.json({ error: "An account already uses that email address." }, { status: 409 });
    console.error("User creation failed:", error.name);
    return NextResponse.json({ error: "Could not add this user." }, { status: 503 });
  }
}

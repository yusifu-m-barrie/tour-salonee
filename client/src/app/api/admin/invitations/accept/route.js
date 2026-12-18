import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import {
  createAdminSession,
  hashToken,
  isSameOriginRequest,
  validateAdminCredentials,
} from "../../../../../lib/admin-auth";
import { connectToPostgres, isPostgresConfigured } from "../../../../../lib/postgres";

export async function POST(request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  }
  if (!isPostgresConfigured()) {
    return NextResponse.json({ error: "Admin database is not configured." }, { status: 503 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "The signup form contains invalid data." }, { status: 400 });
  }

  const validationError = validateAdminCredentials(body || {});
  if (validationError) return NextResponse.json({ error: validationError }, { status: 400 });
  if (typeof body.token !== "string" || body.token.length < 32 || body.token.length > 128) {
    return NextResponse.json({ error: "This invitation link is invalid or expired." }, { status: 400 });
  }

  try {
    const pool = await connectToPostgres();
    const client = await pool.connect();
    let admin;
    let response;

    try {
      await client.query("BEGIN");
      const { rows: invitations } = await client.query(
        `SELECT id, email, role, invited_by FROM user_invitations
         WHERE token_hash = $1 AND accepted_at IS NULL AND expires_at > NOW()
         FOR UPDATE`,
        [hashToken(body.token)],
      );
      const invitation = invitations[0];
      if (!invitation) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "This invitation link is invalid, expired or already used." }, { status: 400 });
      }
      if (body.email.trim().toLowerCase() !== invitation.email) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Use the email address this invitation was created for." }, { status: 403 });
      }

      const id = randomUUID();
      const passwordHash = await bcrypt.hash(body.password, 12);
      const { rows } = await client.query(
        `INSERT INTO users (id, name, email, password_hash, role, status)
         VALUES ($1, $2, $3, $4, $5, 'active')
         RETURNING id, name, email, role, status`,
        [id, body.name.trim(), invitation.email, passwordHash, invitation.role],
      );
      admin = rows[0];
      await client.query(
        "UPDATE user_invitations SET accepted_at = NOW(), accepted_user_id = $2, updated_at = NOW() WHERE id = $1",
        [invitation.id, admin.id],
      );
      await client.query(
        `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, details)
         VALUES ($1, $2, 'account.invitation_accepted', 'user', $2, $3::jsonb)`,
        [
          randomUUID(),
          admin.id,
          JSON.stringify({ role: admin.role, invitedBy: invitation.invited_by }),
        ],
      );
      response = NextResponse.json({
        user: {
          id: String(admin.id),
          name: admin.name,
          email: admin.email,
          role: admin.role,
          status: admin.status,
          isOwner: false,
        },
      }, { status: 201 });
      await createAdminSession(admin.id, response, client);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }

    return response;
  } catch (error) {
    if (error?.code === "23505") {
      return NextResponse.json({ error: "This invitation has already been used or the admin email already exists." }, { status: 409 });
    }
    console.error("Admin invitation signup failed:", error.name);
    return NextResponse.json({ error: "Could not complete admin signup." }, { status: 503 });
  }
}

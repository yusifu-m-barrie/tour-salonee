import { randomBytes, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { ROLE_LABELS, STAFF_INVITATION_ROLES } from "../../../../../lib/access-control";
import { getAdminFromRequest, hashToken, isSameOriginRequest } from "../../../../../lib/admin-auth";
import { isUuid } from "../../../../../lib/tms-data";
import { connectToPostgres, isPostgresConfigured } from "../../../../../lib/postgres";

function invitationUrl(request, token) {
  const baseUrl = process.env.APP_BASE_URL || new URL(request.url).origin;
  const url = new URL("/admin/signup", baseUrl);
  url.searchParams.set("token", token);
  return url.toString();
}

export async function PATCH(request, { params }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  if (!isPostgresConfigured()) return NextResponse.json({ error: "Admin database is not configured." }, { status: 503 });

  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: "Choose a valid invitation." }, { status: 400 });

  try {
    const admin = await getAdminFromRequest(request);
    if (!admin) return NextResponse.json({ error: "Sign in to manage staff invitations." }, { status: 401 });
    if (!admin.isOwner) return NextResponse.json({ error: "Only the owner can manage staff invitations." }, { status: 403 });

    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Provide an email address and staff role." }, { status: 400 });
    }

    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const role = typeof body?.role === "string" ? body.role : "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    }
    if (!STAFF_INVITATION_ROLES.includes(role)) {
      return NextResponse.json({ error: "Choose an eligible staff role." }, { status: 400 });
    }

    const pool = await connectToPostgres();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows: invitations } = await client.query(
        `SELECT id FROM user_invitations
         WHERE id = $1 AND accepted_at IS NULL AND expires_at > NOW()
         FOR UPDATE`,
        [id],
      );
      if (!invitations.length) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "This pending invitation no longer exists or has expired." }, { status: 404 });
      }

      const { rows: existingUsers } = await client.query("SELECT id FROM users WHERE email = $1 LIMIT 1", [email]);
      if (existingUsers.length) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "An account already uses that email address." }, { status: 409 });
      }
      const { rows: duplicateInvitations } = await client.query(
        "SELECT id FROM user_invitations WHERE email = $1 AND accepted_at IS NULL AND id <> $2 LIMIT 1",
        [email, id],
      );
      if (duplicateInvitations.length) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "A pending invitation already exists for that email." }, { status: 409 });
      }

      const token = randomBytes(32).toString("base64url");
      const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);
      const { rows } = await client.query(
        `UPDATE user_invitations
         SET email = $2, role = $3, token_hash = $4, expires_at = $5, updated_at = NOW()
         WHERE id = $1
         RETURNING id, email, role, expires_at`,
        [id, email, role, hashToken(token), expiresAt],
      );
      await client.query(
        `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, details)
         VALUES ($1, $2, 'staff.invitation_updated', 'user_invitation', $3, $4::jsonb)`,
        [randomUUID(), admin.id, id, JSON.stringify({ email, role })],
      );
      await client.query("COMMIT");

      const invitation = rows[0];
      return NextResponse.json({
        invitation: {
          id: String(invitation.id),
          email: invitation.email,
          role: invitation.role,
          roleLabel: ROLE_LABELS[invitation.role] || invitation.role,
          expiresAt: invitation.expires_at,
          acceptedAt: null,
          inviteUrl: invitationUrl(request, token),
        },
      });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    if (error?.code === "23505") return NextResponse.json({ error: "That email already has an account or pending invitation." }, { status: 409 });
    console.error("Staff invitation update failed:", error.name);
    return NextResponse.json({ error: "Could not update the staff invitation." }, { status: 503 });
  }
}

export async function DELETE(request, { params }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  if (!isPostgresConfigured()) return NextResponse.json({ error: "Admin database is not configured." }, { status: 503 });

  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: "Choose a valid invitation." }, { status: 400 });

  try {
    const admin = await getAdminFromRequest(request);
    if (!admin) return NextResponse.json({ error: "Sign in to manage staff invitations." }, { status: 401 });
    if (!admin.isOwner) return NextResponse.json({ error: "Only the owner can manage staff invitations." }, { status: 403 });

    const pool = await connectToPostgres();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query(
        `DELETE FROM user_invitations
         WHERE id = $1 AND accepted_at IS NULL
         RETURNING email, role`,
        [id],
      );
      if (!rows.length) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Only pending invitations can be revoked." }, { status: 409 });
      }
      await client.query(
        `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, details)
         VALUES ($1, $2, 'staff.invitation_revoked', 'user_invitation', $3, $4::jsonb)`,
        [randomUUID(), admin.id, id, JSON.stringify(rows[0])],
      );
      await client.query("COMMIT");
      return NextResponse.json({ revoked: true });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Staff invitation revocation failed:", error.name);
    return NextResponse.json({ error: "Could not revoke the staff invitation." }, { status: 503 });
  }
}

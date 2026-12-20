import { randomBytes, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { ROLE_LABELS, STAFF_MANAGEMENT_ROLES, USER_ROLES } from "../../../../lib/access-control";
import { getAdminFromRequest, hashToken, isSameOriginRequest } from "../../../../lib/admin-auth";
import { connectToPostgres, isPostgresConfigured } from "../../../../lib/postgres";

const INVITATION_DURATION_MS = 72 * 60 * 60 * 1000;

export async function GET(request) {
  if (!isPostgresConfigured()) {
    return NextResponse.json({ error: "Admin database is not configured." }, { status: 503 });
  }
  try {
    const admin = await getAdminFromRequest(request);
    if (!admin) return NextResponse.json({ error: "Sign in to manage admin invitations." }, { status: 401 });
    if (!admin.isOwner) return NextResponse.json({ error: "Only the owner can manage admin invitations." }, { status: 403 });

    const pool = await connectToPostgres();
    const { rows } = await pool.query(
      `SELECT id, email, role, expires_at, accepted_at, created_at
       FROM user_invitations
       WHERE accepted_at IS NOT NULL OR expires_at > NOW()
       ORDER BY created_at DESC
       LIMIT 30`,
    );
    return NextResponse.json({
      invitations: rows.map((invite) => ({
        id: String(invite.id),
        email: invite.email,
        role: invite.role,
        roleLabel: ROLE_LABELS[invite.role] || invite.role,
        expiresAt: invite.expires_at,
        acceptedAt: invite.accepted_at,
        createdAt: invite.created_at,
      })),
    });
  } catch (error) {
    console.error("Admin invitation list failed:", error.name);
    return NextResponse.json({ error: "Could not load admin invitations." }, { status: 503 });
  }
}

export async function POST(request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  }
  if (!isPostgresConfigured()) {
    return NextResponse.json({ error: "Admin database is not configured." }, { status: 503 });
  }

  try {
    const admin = await getAdminFromRequest(request);
    if (!admin) return NextResponse.json({ error: "Sign in to invite administrators." }, { status: 401 });
    if (!admin.isOwner) return NextResponse.json({ error: "Only the owner can invite administrators." }, { status: 403 });

    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Provide an email address." }, { status: 400 });
    }

    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    }
    const role = typeof body.role === "string" ? body.role : USER_ROLES.authorityAdmin;
    if (!STAFF_MANAGEMENT_ROLES.includes(role)) {
      return NextResponse.json({ error: "Choose an eligible staff role." }, { status: 400 });
    }

    const pool = await connectToPostgres();
    const { rows: existingAdmins } = await pool.query(
      "SELECT id FROM users WHERE email = $1 LIMIT 1",
      [email],
    );
    if (existingAdmins.length) {
      return NextResponse.json({ error: "An account already uses that email." }, { status: 409 });
    }

    await pool.query("DELETE FROM user_invitations WHERE expires_at <= NOW()");
    const { rows: pendingInvitations } = await pool.query(
      "SELECT id FROM user_invitations WHERE email = $1 AND accepted_at IS NULL LIMIT 1",
      [email],
    );
    if (pendingInvitations.length) {
      return NextResponse.json({ error: "A pending invitation already exists for that email." }, { status: 409 });
    }

    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + INVITATION_DURATION_MS);
    const id = randomUUID();
    const { rows } = await pool.query(
      `INSERT INTO user_invitations (id, email, token_hash, role, invited_by, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, email, role, expires_at`,
      [id, email, hashToken(token), role, admin.id, expiresAt],
    );
    const invitation = rows[0];
    const baseUrl = process.env.APP_BASE_URL || new URL(request.url).origin;
    const inviteUrl = new URL("/admin/signup", baseUrl);
    inviteUrl.searchParams.set("token", token);

    return NextResponse.json({
      invitation: {
        id: String(invitation.id),
        email: invitation.email,
        role: invitation.role,
        roleLabel: ROLE_LABELS[invitation.role] || invitation.role,
        expiresAt: invitation.expires_at,
        inviteUrl: inviteUrl.toString(),
      },
    }, { status: 201 });
  } catch (error) {
    if (error?.code === "23505") {
      return NextResponse.json({ error: "An account already uses that email or this invitation already exists." }, { status: 409 });
    }
    console.error("Admin invitation creation failed:", error.name);
    return NextResponse.json({ error: "Could not create an admin invitation." }, { status: 503 });
  }
}

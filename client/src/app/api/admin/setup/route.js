import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { createAdminSession, isSameOriginRequest, safeSecretMatch, validateAdminCredentials } from "../../../../lib/admin-auth";
import { USER_ROLES } from "../../../../lib/access-control";
import { connectToPostgres, isPostgresConfigured } from "../../../../lib/postgres";

export async function GET() {
  if (!isPostgresConfigured()) {
    return NextResponse.json({
      databaseConfigured: false,
      setupRequired: false,
      setupEnabled: Boolean(process.env.ADMIN_SETUP_KEY),
    });
  }

  try {
    const pool = await connectToPostgres();
    const { rows } = await pool.query("SELECT id FROM users WHERE role = $1 LIMIT 1", [USER_ROLES.superAdmin]);
    const ownerExists = rows.length > 0;
    return NextResponse.json({
      databaseConfigured: true,
      setupRequired: !ownerExists,
      setupEnabled: Boolean(process.env.ADMIN_SETUP_KEY),
    });
  } catch (error) {
    console.error("Admin setup status could not be loaded:", error.name);
    return NextResponse.json({ error: "Could not connect to the admin database." }, { status: 503 });
  }
}

export async function POST(request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  }
  if (!isPostgresConfigured()) {
    return NextResponse.json({ error: "Set DATABASE_URL before creating the first admin." }, { status: 503 });
  }
  if (!process.env.ADMIN_SETUP_KEY) {
    return NextResponse.json({ error: "Set ADMIN_SETUP_KEY before creating the first admin." }, { status: 503 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "The setup form contains invalid data." }, { status: 400 });
  }

  const validationError = validateAdminCredentials(body || {});
  if (validationError) return NextResponse.json({ error: validationError }, { status: 400 });
  if (typeof body.setupKey !== "string" || body.setupKey.length > 256) {
    return NextResponse.json({ error: "The one-time setup key is incorrect." }, { status: 403 });
  }
  if (!safeSecretMatch(body.setupKey, process.env.ADMIN_SETUP_KEY)) {
    return NextResponse.json({ error: "The one-time setup key is incorrect." }, { status: 403 });
  }

  try {
    const pool = await connectToPostgres();
    const client = await pool.connect();
    let response;
    try {
      await client.query("BEGIN");
      const { rows: owners } = await client.query("SELECT id FROM users WHERE role = $1 LIMIT 1", [USER_ROLES.superAdmin]);
      if (owners.length) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Initial admin setup has already been completed." }, { status: 409 });
      }

      const id = randomUUID();
      const name = body.name.trim();
      const email = body.email.trim().toLowerCase();
      const passwordHash = await bcrypt.hash(body.password, 12);
      const { rows } = await client.query(
        `INSERT INTO users (id, name, email, password_hash, role, status)
         VALUES ($1, $2, $3, $4, $5, 'active')
         RETURNING id, name, email, role, status`,
        [id, name, email, passwordHash, USER_ROLES.superAdmin],
      );
      const admin = rows[0];
      await client.query(
        `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id)
         VALUES ($1, $2, 'account.initial_owner_created', 'user', $2)`,
        [randomUUID(), admin.id],
      );
      response = NextResponse.json({
        admin: { id: String(admin.id), name: admin.name, email: admin.email, role: admin.role, status: admin.status, isOwner: true },
      });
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
      return NextResponse.json({ error: "Initial admin setup is already complete or that email is in use." }, { status: 409 });
    }
    console.error("Initial admin setup failed:", error.name);
    return NextResponse.json({ error: "Could not create the initial admin. Check the database connection and try again." }, { status: 503 });
  }
}

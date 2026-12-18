import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { createUserSession, isSameOriginRequest, userPublicFields } from "../../../../lib/admin-auth";
import { isPostgresConfigured, connectToPostgres } from "../../../../lib/postgres";
import { validateRegistrationInput } from "../../../../lib/account-data";
import { PROVIDER_APPLICATION_ROLES } from "../../../../lib/access-control";

export async function POST(request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  }
  if (!isPostgresConfigured()) {
    return NextResponse.json({ error: "Account registration is unavailable until PostgreSQL is configured." }, { status: 503 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "The registration form contains invalid data." }, { status: 400 });
  }

  const { data, error } = validateRegistrationInput(body);
  if (error) return NextResponse.json({ error }, { status: 400 });

  try {
    const pool = await connectToPostgres();
    const client = await pool.connect();
    let user;
    let response;

    try {
      await client.query("BEGIN");
      const id = randomUUID();
      const passwordHash = await bcrypt.hash(data.password, 12);
      const profile = JSON.stringify(data.phone ? { phone: data.phone } : {});
      const { rows } = await client.query(
        `INSERT INTO users (id, name, email, password_hash, role, status, profile)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
         RETURNING id, name, email, role, status, profile`,
        [id, data.name, data.email, passwordHash, data.role, data.status, profile],
      );
      user = rows[0];

      if (PROVIDER_APPLICATION_ROLES.includes(data.role)) {
        await client.query(
          `INSERT INTO provider_applications (
            id, user_id, role, organization_name, phone, application_note
          ) VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            randomUUID(),
            user.id,
            data.role,
            data.organizationName,
            data.phone,
            data.applicationNote,
          ],
        );
      }

      await client.query(
        `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, details)
         VALUES ($1, $2, 'account.registered', 'user', $2, $3::jsonb)`,
        [randomUUID(), user.id, JSON.stringify({ role: user.role, status: user.status })],
      );
      response = NextResponse.json({ user: userPublicFields(user) }, { status: 201 });
      await createUserSession(user.id, response, client);
      await client.query("COMMIT");
    } catch (transactionError) {
      await client.query("ROLLBACK");
      throw transactionError;
    } finally {
      client.release();
    }

    return response;
  } catch (registrationError) {
    if (registrationError?.code === "23505") {
      return NextResponse.json({ error: "An account already uses that email address." }, { status: 409 });
    }
    console.error("Account registration failed:", registrationError.name);
    return NextResponse.json({ error: "Could not create the account. Check the database connection and try again." }, { status: 503 });
  }
}

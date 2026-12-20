import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { passwordError } from "../../../../lib/account-data";
import { createUserSession, getUserFromRequest, isSameOriginRequest } from "../../../../lib/admin-auth";
import { connectToPostgres, isPostgresConfigured } from "../../../../lib/postgres";

export async function PATCH(request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  if (!isPostgresConfigured()) return NextResponse.json({ error: "Password changes are unavailable." }, { status: 503 });
  try {
    const user = await getUserFromRequest(request);
    if (!user || user.status !== "active") return NextResponse.json({ error: "Sign in to change your password." }, { status: 401 });
    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Enter your current and new password." }, { status: 400 });
    }
    const current = typeof body?.currentPassword === "string" ? body.currentPassword : "";
    const next = body?.newPassword;
    const invalid = passwordError(next);
    if (invalid) return NextResponse.json({ error: invalid }, { status: 400 });

    const pool = await connectToPostgres();
    const { rows } = await pool.query("SELECT password_hash FROM users WHERE id = $1", [user.id]);
    if (!current || !(await bcrypt.compare(current, rows[0].password_hash))) {
      return NextResponse.json({ error: "Your current password is incorrect." }, { status: 400 });
    }
    if (current === next) return NextResponse.json({ error: "Choose a password you are not already using." }, { status: 400 });

    const passwordHash = await bcrypt.hash(next, 12);
    const response = NextResponse.json({ ok: true, role: user.role });
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        "UPDATE users SET password_hash = $2, profile = profile - 'mustChangePassword', updated_at = NOW() WHERE id = $1",
        [user.id, passwordHash],
      );
      // Sign out everywhere else, then start a fresh session here.
      await client.query("DELETE FROM user_sessions WHERE user_id = $1", [user.id]);
      await createUserSession(user.id, response, client);
      await client.query(
        `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id)
         VALUES ($1, $2, 'account.password_changed', 'user', $2)`,
        [randomUUID(), user.id],
      );
      await client.query("COMMIT");
    } catch (transactionError) {
      await client.query("ROLLBACK");
      throw transactionError;
    } finally {
      client.release();
    }
    return response;
  } catch (error) {
    console.error("Password change failed:", error.name);
    return NextResponse.json({ error: "Could not change your password." }, { status: 503 });
  }
}

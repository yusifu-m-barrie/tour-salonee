import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import {
  ADMIN_SESSION_COOKIE,
  adminCookieOptions,
  createUserSession,
  deleteAdminSession,
  getUserFromRequest,
  isSameOriginRequest,
  userPublicFields,
} from "../../../../lib/admin-auth";
import { connectToPostgres, isPostgresConfigured } from "../../../../lib/postgres";
import { clearSignInAttempts, countSignInAttempt, signInLimitMessage } from "../../../../lib/sign-in-limit";

export async function GET(request) {
  if (!isPostgresConfigured()) {
    return NextResponse.json({ error: "Account access is unavailable until PostgreSQL is configured." }, { status: 503 });
  }

  try {
    const user = await getUserFromRequest(request);
    if (!user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
    return NextResponse.json({ user });
  } catch (error) {
    console.error("Account session lookup failed:", error.name);
    return NextResponse.json({ error: "Could not verify the account session." }, { status: 503 });
  }
}

export async function POST(request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  }
  if (!isPostgresConfigured()) {
    return NextResponse.json({ error: "Account sign-in is unavailable until PostgreSQL is configured." }, { status: 503 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "The sign-in form contains invalid data." }, { status: 400 });
  }

  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length === 0 || Buffer.byteLength(password, "utf8") > 72) {
    return NextResponse.json({ error: "Enter your email and password." }, { status: 400 });
  }

  try {
    const pool = await connectToPostgres();
    const attempt = await countSignInAttempt(pool, request, email);
    if (attempt.secondsLeft) {
      return NextResponse.json(
        { error: signInLimitMessage(attempt.secondsLeft) },
        { status: 429, headers: { "Retry-After": String(attempt.secondsLeft) } },
      );
    }
    const { rows } = await pool.query(
      "SELECT id, name, email, role, status, password_hash, profile FROM users WHERE email = $1 LIMIT 1",
      [email],
    );
    const user = rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return NextResponse.json({ error: "Email or password is incorrect." }, { status: 401 });
    }
    await clearSignInAttempts(pool, attempt);
    if (user.status === "suspended") {
      return NextResponse.json({ error: "This account is suspended. Contact Tour Salone support." }, { status: 403 });
    }

    const response = NextResponse.json({ user: userPublicFields(user) });
    await createUserSession(user.id, response);
    return response;
  } catch (error) {
    console.error("Account sign-in failed:", error.name);
    return NextResponse.json({ error: "Could not sign in. Check the database connection." }, { status: 503 });
  }
}

export async function DELETE(request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  }

  try {
    await deleteAdminSession(request);
    const response = NextResponse.json({ ok: true });
    response.cookies.set(ADMIN_SESSION_COOKIE, "", adminCookieOptions());
    return response;
  } catch (error) {
    console.error("Account sign-out failed:", error.name);
    return NextResponse.json({ error: "Could not end the account session." }, { status: 503 });
  }
}

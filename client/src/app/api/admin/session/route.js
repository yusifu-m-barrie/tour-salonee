import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import {
  adminCookieOptions,
  adminPublicFields,
  ADMIN_SESSION_COOKIE,
  createAdminSession,
  deleteAdminSession,
  getAdminFromRequest,
  isSameOriginRequest,
} from "../../../../lib/admin-auth";
import { isAdminAccessRole } from "../../../../lib/access-control";
import { connectToPostgres, isPostgresConfigured } from "../../../../lib/postgres";
import { clearSignInAttempts, countSignInAttempt, signInLimitMessage } from "../../../../lib/sign-in-limit";

export async function GET(request) {
  if (!isPostgresConfigured()) {
    return NextResponse.json({ error: "Admin database is not configured." }, { status: 503 });
  }

  try {
    const admin = await getAdminFromRequest(request);
    if (!admin) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
    return NextResponse.json({ admin });
  } catch (error) {
    console.error("Admin session lookup failed:", error.name);
    return NextResponse.json({ error: "Could not verify the admin session." }, { status: 503 });
  }
}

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
    return NextResponse.json({ error: "The sign-in form contains invalid data." }, { status: 400 });
  }

  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length === 0 || Buffer.byteLength(password, "utf8") > 72) {
    return NextResponse.json({ error: "Enter your admin email and password." }, { status: 400 });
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
      "SELECT id, name, email, role, status, password_hash FROM users WHERE email = $1 LIMIT 1",
      [email],
    );
    const admin = rows[0];
    if (!admin || !(await bcrypt.compare(password, admin.password_hash))) {
      return NextResponse.json({ error: "Email or password is incorrect." }, { status: 401 });
    }
    await clearSignInAttempts(pool, attempt);
    if (admin.status !== "active" || !isAdminAccessRole(admin.role)) {
      return NextResponse.json({ error: "This account does not have access to the administration workspace." }, { status: 403 });
    }

    const response = NextResponse.json({ admin: adminPublicFields(admin) });
    await createAdminSession(admin.id, response);
    return response;
  } catch (error) {
    console.error("Admin sign-in failed:", error.name);
    return NextResponse.json({ error: "Could not sign in. Check the admin database connection." }, { status: 503 });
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
    console.error("Admin sign-out failed:", error.name);
    return NextResponse.json({ error: "Could not end the admin session." }, { status: 503 });
  }
}


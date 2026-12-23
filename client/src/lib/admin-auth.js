import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { isAdminAccessRole, USER_ROLES } from "./access-control.js";
import { connectToPostgres } from "./postgres.js";
import { rememberDevice } from "./sign-in-limit.js";

export const ADMIN_SESSION_COOKIE = "tour_salone_admin_session";
const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

export function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

export function isSameOriginRequest(request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;

  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

export async function createUserSession(userId, response, transactionClient) {
  const database = transactionClient || await connectToPostgres();
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);

  await database.query("DELETE FROM user_sessions WHERE expires_at <= NOW()");
  await database.query(
    "INSERT INTO user_sessions (id, user_id, token_hash, expires_at) VALUES ($1, $2, $3, $4)",
    [randomUUID(), userId, hashToken(token), expiresAt],
  );

  response.cookies.set(ADMIN_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
  await rememberDevice(database, userId, response);
}

export const createAdminSession = createUserSession;

export async function getAdminFromRequest(request) {
  const user = await getUserFromRequest(request);
  if (!user || user.status !== "active" || !isAdminAccessRole(user.role)) return null;

  return {
    ...user,
    isOwner: user.role === USER_ROLES.superAdmin,
  };
}

/** Tells a public page whether to offer booking, sign-in, or neither. */
export async function getViewer(cookies) {
  const user = await getUserFromRequest({ cookies });
  if (!user || user.status !== "active") return "guest";
  return user.role === USER_ROLES.tourist ? "traveller" : "staff";
}

export async function getUserFromRequest(request) {
  const token = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;
  if (!token) return null;

  const pool = await connectToPostgres();
  const { rows } = await pool.query(
    `SELECT users.id, users.name, users.email, users.role, users.status, users.profile
     FROM user_sessions
     INNER JOIN users ON users.id = user_sessions.user_id
     WHERE user_sessions.token_hash = $1 AND user_sessions.expires_at > NOW()
     LIMIT 1`,
    [hashToken(token)],
  );
  const user = rows[0];
  if (!user) return null;

  return {
    id: String(user.id),
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    profile: user.profile,
  };
}

export async function deleteAdminSession(request) {
  const token = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;
  if (!token) return;

  const pool = await connectToPostgres();
  await pool.query("DELETE FROM user_sessions WHERE token_hash = $1", [hashToken(token)]);
}

export function adminCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  };
}

export function adminPublicFields(admin) {
  return {
    id: String(admin.id),
    name: admin.name,
    email: admin.email,
    role: admin.role,
    status: admin.status || "active",
    isOwner: admin.role === USER_ROLES.superAdmin,
  };
}

export function userPublicFields(user) {
  return {
    id: String(user.id),
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    profile: user.profile || {},
  };
}

export function validateAdminCredentials({ email, name, password }) {
  if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || email.length > 254) {
    return "Enter a valid email address.";
  }
  if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 80) {
    return "Enter your name (2–80 characters).";
  }
  if (
    typeof password !== "string"
    || password.length < 12
    || Buffer.byteLength(password, "utf8") > 72
  ) {
    return "Use a password of at least 12 characters and no more than 72 bytes.";
  }
  return null;
}

export function safeSecretMatch(provided, expected) {
  if (typeof provided !== "string" || !expected) return false;
  const providedHash = createHash("sha256").update(provided).digest();
  const expectedHash = createHash("sha256").update(expected).digest();
  return providedHash.length === expectedHash.length
    && timingSafeEqual(providedHash, expectedHash);
}

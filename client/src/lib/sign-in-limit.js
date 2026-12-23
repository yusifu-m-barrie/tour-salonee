import { createHash, randomBytes } from "node:crypto";
import { isIP } from "node:net";

export const SIGN_IN_WINDOW_MINUTES = 15;
export const MAX_SIGN_IN_ATTEMPTS = 5;
// Higher, because many phones in one mobile network can share an address.
export const MAX_ATTEMPTS_PER_IP = 30;

const DEVICE_COOKIE = "tour_salone_device";
const DEVICE_DAYS = 90;

const hash = (value) => createHash("sha256").update(value).digest("hex");

/**
 * The visitor's address, read from the one header the hosting provider sets itself
 * (CLIENT_IP_HEADER). Without that setting there is no address to trust, because visitors can
 * send any header they like. An IPv6 address is cut to its /64 network, which one person controls.
 */
export function clientNetwork(request, headerName = process.env.CLIENT_IP_HEADER) {
  if (!headerName) return "";
  const address = (request.headers.get(headerName.trim()) || "").trim().toLowerCase().replace(/^::ffff:(?=\d+\.)/, "");
  if (isIP(address) !== 6) return isIP(address) ? address : "";
  const [start, end] = address.split("%")[0].split("::");
  const groups = start ? start.split(":") : [];
  const tail = end ? end.split(":") : [];
  const full = end === undefined ? groups : [...groups, ...Array(Math.max(0, 8 - groups.length - tail.length)).fill("0"), ...tail];
  return `${full.slice(0, 4).map((group) => parseInt(group, 16).toString(16)).join(":")}::/64`;
}

/** Adds one attempt to a count. Returns the seconds left to wait, or 0 when under the limit. */
async function countAttempt(database, key, limit) {
  const { rows } = await database.query(
    `INSERT INTO sign_in_attempts AS saved (email_hash, attempts, window_started_at)
     VALUES ($1, 1, NOW())
     ON CONFLICT (email_hash) DO UPDATE SET
       attempts = CASE WHEN saved.window_started_at <= NOW() - make_interval(mins => $2)
         THEN 1 ELSE LEAST(saved.attempts + 1, 1000) END,
       window_started_at = CASE WHEN saved.window_started_at <= NOW() - make_interval(mins => $2)
         THEN NOW() ELSE saved.window_started_at END
     RETURNING attempts,
       CEIL(EXTRACT(EPOCH FROM window_started_at + make_interval(mins => $2) - NOW()))::int AS seconds_left`,
    [key, SIGN_IN_WINDOW_MINUTES],
  );
  return rows[0].attempts > limit ? Math.max(1, rows[0].seconds_left) : 0;
}

/**
 * Counts a sign-in attempt. Call it before checking the password, so that attempts sent at the
 * same time are all counted. Unknown email addresses are counted too, so the answer never shows
 * whether an account exists. Trying again while blocked does not extend the wait.
 *
 * A browser that has signed in to this account before has a count of its own, so nobody else's
 * wrong passwords can lock its owner out.
 */
export async function countSignInAttempt(database, request, email) {
  const deviceToken = request.cookies.get(DEVICE_COOKIE)?.value;
  if (deviceToken) {
    const { rows } = await database.query(
      `SELECT 1 FROM known_devices INNER JOIN users ON users.id = known_devices.user_id
       WHERE known_devices.token_hash = $1 AND users.email = $2 AND known_devices.expires_at > NOW()`,
      [hash(deviceToken), email],
    );
    if (rows.length) {
      const key = hash(`device:${deviceToken}`);
      return { key, secondsLeft: await countAttempt(database, key, MAX_SIGN_IN_ATTEMPTS) };
    }
  }

  // The address comes first: once it is blocked, it cannot use up the attempts of more accounts.
  const network = clientNetwork(request);
  const networkKey = network && hash(`ip:${network}`);
  const key = hash(email);
  const networkWait = networkKey ? await countAttempt(database, networkKey, MAX_ATTEMPTS_PER_IP) : 0;
  return { key, networkKey, secondsLeft: networkWait || await countAttempt(database, key, MAX_SIGN_IN_ATTEMPTS) };
}

/** After a correct password: forgets the account's count, and takes this attempt off the address. */
export async function clearSignInAttempts(database, { key, networkKey }) {
  if (networkKey) {
    // Only this attempt, or signing in to one's own account would reset the count for guessing others.
    await database.query("UPDATE sign_in_attempts SET attempts = GREATEST(attempts - 1, 0) WHERE email_hash = $1", [networkKey]);
  }
  await database.query(
    `DELETE FROM sign_in_attempts
     WHERE email_hash = $1 OR window_started_at <= NOW() - make_interval(mins => $2)`,
    [key, SIGN_IN_WINDOW_MINUTES],
  );
}

/** Remembers that this browser has signed in to the account. It does not sign anyone in. */
export async function rememberDevice(database, userId, response) {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + DEVICE_DAYS * 24 * 60 * 60 * 1000);
  await database.query("DELETE FROM known_devices WHERE expires_at <= NOW()");
  await database.query("INSERT INTO known_devices (token_hash, user_id, expires_at) VALUES ($1, $2, $3)", [hash(token), userId, expires]);
  response.cookies.set(DEVICE_COOKIE, token, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/api",
    expires,
  });
}

export function signInLimitMessage(secondsLeft) {
  const minutes = Math.ceil(secondsLeft / 60);
  return `Too many sign-in attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`;
}

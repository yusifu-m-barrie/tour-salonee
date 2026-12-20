/**
 * Creates one demo account for every role except the owner, plus one provider
 * application waiting for review. Safe to run again: the demo accounts are reset.
 *
 * Run from the client folder:  npm run seed:demo
 * The shared password is DEMO_ACCOUNT_PASSWORD in .env.local (created if missing).
 */
import { randomBytes, randomUUID } from "node:crypto";
import { appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import bcrypt from "bcryptjs";
import { PROVIDER_APPLICATION_ROLES, ROLE_LABELS, USER_ROLES } from "../src/lib/access-control.js";
import { connectToPostgres } from "../src/lib/postgres.js";

if (process.env.NODE_ENV === "production") {
  console.error("Demo accounts must not be created in production.");
  process.exit(1);
}

const accounts = [
  { name: "Aminata Sesay", email: "authority@example.com", role: USER_ROLES.authorityAdmin },
  { name: "Ibrahim Conteh", email: "destinations@example.com", role: USER_ROLES.destinationManager },
  { name: "Fatmata Koroma", email: "operator@example.com", role: USER_ROLES.tourOperator, organization: "Demo Coast Tours" },
  { name: "Abu Bangura", email: "guide@example.com", role: USER_ROLES.tourGuide },
  { name: "Mariama Jalloh", email: "stays@example.com", role: USER_ROLES.accommodationManager, organization: "Demo Beach Lodge" },
  { name: "Sorie Turay", email: "transport@example.com", role: USER_ROLES.transportProvider, organization: "Demo Salone Transfers" },
  { name: "Isatu Mansaray", email: "traveller@example.com", role: USER_ROLES.tourist },
  { name: "Foday Kargbo", email: "support@example.com", role: USER_ROLES.customerSupport },
  { name: "Hawa Dumbuya", email: "applicant@example.com", role: USER_ROLES.tourOperator, organization: "Demo Hill Walks", pending: true },
];

let password = process.env.DEMO_ACCOUNT_PASSWORD;
if (!password) {
  password = randomBytes(12).toString("base64url");
  appendFileSync(
    fileURLToPath(new URL("../.env.local", import.meta.url)),
    `\n# Shared password for the demo accounts (npm run seed:demo)\nDEMO_ACCOUNT_PASSWORD=${password}\n`,
  );
}

const passwordHash = await bcrypt.hash(password, 12);
const pool = await connectToPostgres();
const client = await pool.connect();
try {
  await client.query("BEGIN");
  for (const account of accounts) {
    const organization = account.organization || "";
    const { rows } = await client.query(
      `INSERT INTO users (id, name, email, password_hash, role, status, profile)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
       ON CONFLICT (email) DO UPDATE
         SET name = EXCLUDED.name, password_hash = EXCLUDED.password_hash, role = EXCLUDED.role,
             status = EXCLUDED.status, profile = EXCLUDED.profile, updated_at = NOW()
       RETURNING id`,
      [
        randomUUID(), account.name, account.email, passwordHash, account.role,
        account.pending ? "pending" : "active",
        JSON.stringify({ phone: "", organizationName: organization }),
      ],
    );
    if (PROVIDER_APPLICATION_ROLES.includes(account.role)) {
      await client.query("DELETE FROM provider_applications WHERE user_id = $1", [rows[0].id]);
      await client.query(
        `INSERT INTO provider_applications (id, user_id, role, organization_name, phone, application_note, status)
         VALUES ($1, $2, $3, $4, '', $5, $6)`,
        [
          randomUUID(), rows[0].id, account.role, organization,
          "Demonstration account. This is not a real business.",
          account.pending ? "pending" : "approved",
        ],
      );
    }
    console.log(`${account.email.padEnd(28)} ${ROLE_LABELS[account.role]}${account.pending ? " (waiting for approval)" : ""}`);
  }
  await client.query("COMMIT");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  client.release();
  await pool.end();
}
console.log("\nPassword: see DEMO_ACCOUNT_PASSWORD in client/.env.local");

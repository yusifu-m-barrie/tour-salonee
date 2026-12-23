import { randomUUID } from "node:crypto";
import { canDecideReservation, USER_ROLES } from "./access-control.js";
import { homePathForRole } from "./redirects.js";

const DECIDING_ROLES = [
  USER_ROLES.superAdmin,
  USER_ROLES.authorityAdmin,
  USER_ROLES.accommodationManager,
  USER_ROLES.destinationManager,
];

/** Tells every active member of staff who can answer a stay or visit request about it. */
export async function notifyReservationStaff(database, { type, managerId, title = "New booking request", body }) {
  const { rows } = await database.query(
    "SELECT id, role FROM users WHERE status = 'active' AND role = ANY($1::text[])",
    [DECIDING_ROLES],
  );
  const staff = rows.filter((user) => canDecideReservation(user, { type, managerId }));
  if (!staff.length) return;

  await database.query(
    `INSERT INTO notifications (id, user_id, title, body, href)
     SELECT item.id, item.user_id, $5, LEFT($4, 500), item.href
     FROM unnest($1::uuid[], $2::uuid[], $3::text[]) AS item(id, user_id, href)`,
    [staff.map(() => randomUUID()), staff.map((user) => user.id), staff.map((user) => homePathForRole(user.role)), body, title],
  );
}

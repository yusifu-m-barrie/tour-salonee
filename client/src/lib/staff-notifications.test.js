import assert from "node:assert/strict";
import test from "node:test";
import { USER_ROLES } from "./access-control.js";
import { notifyReservationStaff } from "./staff-notifications.js";

const staff = [
  { id: "owner", role: USER_ROLES.superAdmin },
  { id: "authority", role: USER_ROLES.authorityAdmin },
  { id: "manager", role: USER_ROLES.accommodationManager },
  { id: "other-manager", role: USER_ROLES.accommodationManager },
  { id: "destinations", role: USER_ROLES.destinationManager },
];

async function notified(reservation) {
  const inserts = [];
  await notifyReservationStaff({
    query: async (sql, values) => {
      if (sql.startsWith("SELECT")) return { rows: staff };
      inserts.push(values);
      return { rows: [] };
    },
  }, { ...reservation, body: "A request" });
  const [, users, links] = inserts[0];
  return Object.fromEntries(users.map((user, index) => [user, links[index]]));
}

test("a stay request reaches administrators and only the manager of that property", async () => {
  assert.deepEqual(await notified({ type: "accommodation", managerId: "manager" }), {
    owner: "/admin", authority: "/authority", manager: "/workspace",
  });
  assert.deepEqual(Object.keys(await notified({ type: "accommodation", managerId: null })), ["owner", "authority"]);
});

test("a visit request reaches administrators and destination managers", async () => {
  assert.deepEqual(await notified({ type: "destination_visit" }), {
    owner: "/admin", authority: "/authority", destinations: "/authority",
  });
});

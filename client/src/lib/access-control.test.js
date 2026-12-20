import assert from "node:assert/strict";
import test from "node:test";
import { STAFF_MANAGEMENT_ROLES, USER_ROLES } from "./access-control.js";

test("every role has exactly one way to be created", () => {
  const created = [USER_ROLES.superAdmin, USER_ROLES.tourist, ...STAFF_MANAGEMENT_ROLES];
  assert.deepEqual([...created].sort(), Object.values(USER_ROLES).sort());
});

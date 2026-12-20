import assert from "node:assert/strict";
import test from "node:test";
import { canDecideReservation, STAFF_MANAGEMENT_ROLES, USER_ROLES } from "./access-control.js";

test("every role has exactly one way to be created", () => {
  const created = [USER_ROLES.superAdmin, USER_ROLES.tourist, ...STAFF_MANAGEMENT_ROLES];
  assert.deepEqual([...created].sort(), Object.values(USER_ROLES).sort());
});

test("only the admin or the officer in charge can decide a booking", () => {
  const stay = { type: "accommodation", managerId: "m1" };
  const visit = { type: "destination_visit", managerId: null };
  const can = (role, reservation, id = "m1") => canDecideReservation({ role, id }, reservation);
  assert.equal(can("super_admin", stay), true);
  assert.equal(can("tourism_authority_admin", visit), true);
  assert.equal(can("accommodation_manager", stay), true);
  assert.equal(can("accommodation_manager", stay, "m2"), false);
  assert.equal(can("accommodation_manager", { ...stay, managerId: null }, null), false);
  assert.equal(can("accommodation_manager", visit), false);
  assert.equal(can("destination_manager", visit), true);
  assert.equal(can("destination_manager", stay), false);
  assert.equal(can("tourist", stay), false);
});

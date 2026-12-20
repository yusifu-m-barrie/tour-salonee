import assert from "node:assert/strict";
import test from "node:test";
import { validateAdminUserInput, validateRegistrationInput } from "./account-data.js";
import { STAFF_MANAGEMENT_ROLES, USER_ROLES } from "./access-control.js";

const person = { name: "Aminata Koroma", email: " Aminata@example.com ", password: "a-secure-password-123" };

test("public registration creates an active traveller account", () => {
  for (const input of [person, { ...person, role: USER_ROLES.tourist }]) {
    const { data, error } = validateRegistrationInput(input);
    assert.equal(error, undefined);
    assert.equal(data.email, "aminata@example.com");
    assert.equal(data.role, USER_ROLES.tourist);
    assert.equal(data.status, "active");
  }
});

test("public registration refuses every other role", () => {
  for (const role of [...STAFF_MANAGEMENT_ROLES, USER_ROLES.superAdmin]) {
    assert.match(validateRegistrationInput({ ...person, role }).error, /only traveller accounts/i);
  }
});

test("the owner can add every role except tourist and owner", () => {
  for (const role of STAFF_MANAGEMENT_ROLES) {
    const { data, error } = validateAdminUserInput({ ...person, role, organizationName: "Salone Trails" });
    assert.equal(error, undefined);
    assert.equal(data.role, role);
  }
  for (const role of [USER_ROLES.tourist, USER_ROLES.superAdmin, ""]) {
    assert.match(validateAdminUserInput({ ...person, role }).error, /choose a role/i);
  }
});

test("businesses need a name but guides and staff do not", () => {
  assert.match(validateAdminUserInput({ ...person, role: USER_ROLES.transportProvider }).error, /business or service name/i);
  assert.equal(validateAdminUserInput({ ...person, role: USER_ROLES.tourGuide }).error, undefined);
  assert.equal(validateAdminUserInput({ ...person, role: USER_ROLES.customerSupport }).error, undefined);
});

test("short passwords are refused", () => {
  assert.match(validateAdminUserInput({ ...person, role: USER_ROLES.tourGuide, password: "short" }).error, /at least 12/i);
});

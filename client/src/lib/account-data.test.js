import assert from "node:assert/strict";
import test from "node:test";
import { validateRegistrationInput } from "./account-data.js";
import { USER_ROLES } from "./access-control.js";

const touristRegistration = {
  name: "Aminata Koroma",
  email: " aminata@example.com ",
  password: "a-secure-password-123",
  role: USER_ROLES.tourist,
};

test("normalizes tourist registration and activates the account", () => {
  const result = validateRegistrationInput(touristRegistration);

  assert.equal(result.error, undefined);
  assert.equal(result.data.email, "aminata@example.com");
  assert.equal(result.data.status, "active");
});

test("keeps provider registrations pending and validates their application details", () => {
  const result = validateRegistrationInput({
    ...touristRegistration,
    role: USER_ROLES.tourOperator,
    organizationName: "Salone Trails",
    applicationNote: "We run guided cultural and nature tours in the Western Area.",
  });

  assert.equal(result.error, undefined);
  assert.equal(result.data.status, "pending");
  assert.equal(result.data.role, USER_ROLES.tourOperator);
});

test("rejects staff roles from public registration", () => {
  const result = validateRegistrationInput({
    ...touristRegistration,
    role: USER_ROLES.authorityAdmin,
  });

  assert.match(result.error, /eligible account type/i);
});

test("requires meaningful provider application details", () => {
  const result = validateRegistrationInput({
    ...touristRegistration,
    role: USER_ROLES.transportProvider,
    organizationName: "Salone Cars",
    applicationNote: "short",
  });

  assert.match(result.error, /service or qualifications/i);
});

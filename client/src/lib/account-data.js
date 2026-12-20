import { PROVIDER_APPLICATION_ROLES, STAFF_MANAGEMENT_ROLES, USER_ROLES } from "./access-control.js";

const text = (value) => (typeof value === "string" ? value.trim() : "");

export function passwordError(password) {
  return typeof password !== "string" || password.length < 12 || Buffer.byteLength(password, "utf8") > 72
    ? "Use a password of at least 12 characters and no more than 72 bytes."
    : null;
}

function validateAccountBasics(input) {
  const name = text(input.name);
  const email = text(input.email).toLowerCase();
  const phone = text(input.phone);
  if (name.length < 2 || name.length > 80) return { error: "Enter a name (2–80 characters)." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return { error: "Enter a valid email address." };
  const invalidPassword = passwordError(input.password);
  if (invalidPassword) return { error: invalidPassword };
  if (phone.length > 40) return { error: "Phone number must be 40 characters or fewer." };
  return { data: { name, email, password: input.password, phone } };
}

/** Public registration. It only ever creates traveller accounts. */
export function validateRegistrationInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { error: "Provide your account details." };
  if (input.role !== undefined && input.role !== USER_ROLES.tourist) {
    return { error: "Only traveller accounts can be registered here. The administrator adds all other accounts." };
  }
  const { data, error } = validateAccountBasics(input);
  return error ? { error } : { data: { ...data, role: USER_ROLES.tourist, status: "active" } };
}

/** Accounts the owner adds from the admin dashboard. */
export function validateAdminUserInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { error: "Provide the user's details." };
  if (!STAFF_MANAGEMENT_ROLES.includes(input.role)) return { error: "Choose a role for this user." };
  const { data, error } = validateAccountBasics(input);
  if (error) return { error };
  const organizationName = text(input.organizationName);
  const needsOrganization = PROVIDER_APPLICATION_ROLES.includes(input.role) && input.role !== USER_ROLES.tourGuide;
  if ((needsOrganization && organizationName.length < 2) || organizationName.length > 120) {
    return { error: "Enter the business or service name (2–120 characters)." };
  }
  return { data: { ...data, role: input.role, organizationName } };
}

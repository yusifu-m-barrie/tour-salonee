import { PROVIDER_APPLICATION_ROLES, USER_ROLES } from "./access-control.js";

export function validateRegistrationInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { error: "Provide your account details." };
  }

  const name = typeof input.name === "string" ? input.name.trim() : "";
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const password = typeof input.password === "string" ? input.password : "";
  const role = typeof input.role === "string" ? input.role : "";
  const organizationName = typeof input.organizationName === "string" ? input.organizationName.trim() : "";
  const phone = typeof input.phone === "string" ? input.phone.trim() : "";
  const applicationNote = typeof input.applicationNote === "string" ? input.applicationNote.trim() : "";

  if (name.length < 2 || name.length > 80) return { error: "Enter your name (2–80 characters)." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return { error: "Enter a valid email address." };
  }
  if (password.length < 12 || Buffer.byteLength(password, "utf8") > 72) {
    return { error: "Use a password of at least 12 characters and no more than 72 bytes." };
  }
  if (role !== USER_ROLES.tourist && !PROVIDER_APPLICATION_ROLES.includes(role)) {
    return { error: "Choose an eligible account type." };
  }

  if (PROVIDER_APPLICATION_ROLES.includes(role)) {
    if (role !== USER_ROLES.tourGuide && (organizationName.length < 2 || organizationName.length > 120)) {
      return { error: "Enter your business or service name (2–120 characters)." };
    }
    if (phone.length > 40) return { error: "Phone number must be 40 characters or fewer." };
    if (applicationNote.length < 20 || applicationNote.length > 2000) {
      return { error: "Tell us about your service or qualifications (20–2,000 characters)." };
    }
  } else if (phone.length > 40) {
    return { error: "Phone number must be 40 characters or fewer." };
  }

  return {
    data: {
      name,
      email,
      password,
      role,
      organizationName,
      phone,
      applicationNote,
      status: role === USER_ROLES.tourist ? "active" : "pending",
    },
  };
}

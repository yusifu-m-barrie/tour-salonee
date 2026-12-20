import { USER_ROLES } from "./access-control.js";

/** Only same-site paths are accepted, so a crafted link cannot send people elsewhere after sign-in. */
export function safeRedirectPath(value) {
  return typeof value === "string"
    && value.startsWith("/")
    && !value.startsWith("//")
    && !value.includes("\\")
    ? value
    : "";
}

/** The page each role works from after signing in. */
export function homePathForRole(role) {
  if (role === USER_ROLES.superAdmin) return "/admin";
  if (role === USER_ROLES.authorityAdmin || role === USER_ROLES.destinationManager) return "/authority";
  return "/workspace";
}

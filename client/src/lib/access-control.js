export const USER_ROLES = {
  superAdmin: "super_admin",
  authorityAdmin: "tourism_authority_admin",
  tourOperator: "tour_operator",
  destinationManager: "destination_manager",
  tourGuide: "tour_guide",
  accommodationManager: "accommodation_manager",
  transportProvider: "transport_provider",
  tourist: "tourist",
  customerSupport: "customer_support",
};

export const ROLE_LABELS = {
  [USER_ROLES.superAdmin]: "Super administrator",
  [USER_ROLES.authorityAdmin]: "Tourism authority administrator",
  [USER_ROLES.tourOperator]: "Tour operator",
  [USER_ROLES.destinationManager]: "Destination manager",
  [USER_ROLES.tourGuide]: "Tour guide",
  [USER_ROLES.accommodationManager]: "Accommodation manager",
  [USER_ROLES.transportProvider]: "Transport provider",
  [USER_ROLES.tourist]: "Tourist",
  [USER_ROLES.customerSupport]: "Customer support",
};

// Only travellers register publicly at /register. Every other account is added by the owner.
export const PROVIDER_APPLICATION_ROLES = [
  USER_ROLES.tourOperator,
  USER_ROLES.tourGuide,
  USER_ROLES.accommodationManager,
  USER_ROLES.transportProvider,
];

// Roles the owner can give, either by adding the account or by sending an invitation.
export const STAFF_MANAGEMENT_ROLES = [
  USER_ROLES.authorityAdmin,
  USER_ROLES.destinationManager,
  USER_ROLES.customerSupport,
  ...PROVIDER_APPLICATION_ROLES,
];

export const ADMIN_ACCESS_ROLES = [
  USER_ROLES.superAdmin,
  USER_ROLES.authorityAdmin,
];

export const AUTHORITY_ACCESS_ROLES = [
  USER_ROLES.superAdmin,
  USER_ROLES.authorityAdmin,
  USER_ROLES.destinationManager,
];

export const PROVIDER_ACCESS_ROLES = [
  USER_ROLES.tourOperator,
  USER_ROLES.tourGuide,
  USER_ROLES.accommodationManager,
  USER_ROLES.transportProvider,
];

export function isAdminAccessRole(role) {
  return ADMIN_ACCESS_ROLES.includes(role);
}

export function isAuthorityAccessRole(role) {
  return AUTHORITY_ACCESS_ROLES.includes(role);
}

/**
 * Who may accept or reject a stay or visit request: administrators for any of them, an
 * accommodation manager for the hotels they are in charge of, a destination manager for visits.
 */
export function canDecideReservation(user, { type, managerId }) {
  if (isAdminAccessRole(user.role)) return true;
  if (type === "accommodation") return user.role === USER_ROLES.accommodationManager && Boolean(managerId) && managerId === user.id;
  return type === "destination_visit" && user.role === USER_ROLES.destinationManager;
}

export function isProviderAccessRole(role) {
  return PROVIDER_ACCESS_ROLES.includes(role);
}

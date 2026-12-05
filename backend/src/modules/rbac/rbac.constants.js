/**
 * Canonical system roles defined in OWNER_ADMIN_RBAC.md.
 * @readonly
 * @enum {string}
 */
export const ROLES = Object.freeze({
  OWNER: 'OWNER',
  ADMIN: 'ADMIN',
  CANDIDATE: 'CANDIDATE',
  EMPLOYER: 'EMPLOYER',
  FREELANCER: 'FREELANCER',
  CLIENT: 'CLIENT'
});

/**
 * Roles permitted via public self-registration.
 * OWNER and ADMIN are strictly excluded.
 * @type {readonly string[]}
 */
export const PUBLIC_REGISTER_ROLES = Object.freeze([
  ROLES.CANDIDATE,
  ROLES.EMPLOYER,
  ROLES.FREELANCER,
  ROLES.CLIENT
]);

/**
 * All valid role codes.
 * @type {readonly string[]}
 */
export const ALL_ROLES = Object.freeze(Object.values(ROLES));

/**
 * Granular permissions delegable to ADMIN users by OWNER.
 * @type {readonly string[]}
 */
export const ADMIN_PERMISSIONS = Object.freeze([
  'gov:read',
  'gov:write',
  'gov:verify',
  'gov:delete',
  'jobs:read',
  'jobs:moderate',
  'jobs:delete',
  'freelance:read',
  'freelance:moderate',
  'freelance:delete',
  'blog:read',
  'blog:write',
  'blog:publish',
  'blog:delete',
  'alerts:read',
  'alerts:write',
  'alerts:pin',
  'locations:read',
  'locations:write',
  'taxonomy:read',
  'taxonomy:write',
  'users:read',
  'users:suspend',
  'analytics:read'
]);

/**
 * Portal scopes for delegated ADMINs.
 * @type {readonly string[]}
 */
export const PORTAL_SCOPES = Object.freeze([
  'GOV',
  'PRIVATE',
  'FREELANCE',
  'TOOLS',
  'BLOG'
]);

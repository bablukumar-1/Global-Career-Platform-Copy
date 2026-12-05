import { ROLES } from '../modules/rbac/rbac.constants.js';
import { AppError } from '../utils/appError.js';

/**
 * Evaluates whether an authenticated user satisfies role, permission, portal, and country scope checks.
 * Implements Owner supremacy and explicit deny-by-default.
 *
 * @param {Record<string, any> | undefined} user - Authenticated user attached by `authenticate`.
 * @param {{
 *   allowedRoles?: string[],
 *   requiredPermission?: string,
 *   portal?: string,
 *   countryCode?: string
 * }} policy - Authorization policy.
 * @returns {boolean}
 */
export function isAuthorized(user, policy) {
  if (!user || !user.roleCode) {
    return false;
  }

  if (user.roleCode === ROLES.OWNER) {
    if (policy.allowedRoles && !policy.allowedRoles.includes(ROLES.OWNER)) {
      return false;
    }
    return true;
  }

  if (policy.allowedRoles && !policy.allowedRoles.includes(user.roleCode)) {
    return false;
  }

  if (policy.requiredPermission) {
    if (user.roleCode !== ROLES.ADMIN) {
      return false;
    }
    const permissions = Array.isArray(user.delegatedPermissions) ? user.delegatedPermissions : [];
    if (!permissions.includes(policy.requiredPermission)) {
      return false;
    }
  }

  if (policy.portal && user.roleCode === ROLES.ADMIN) {
    const portals = user.delegatedScope?.portals || [];
    if (!portals.includes(policy.portal)) {
      return false;
    }
  }

  if (policy.countryCode && user.roleCode === ROLES.ADMIN) {
    const countries = user.delegatedScope?.countries || [];
    if (!countries.includes(String(policy.countryCode).toUpperCase())) {
      return false;
    }
  }

  return true;
}

/**
 * Restricts access strictly to the platform OWNER.
 *
 * @returns {import('express').RequestHandler}
 */
export function requireOwner() {
  return (req, _res, next) => {
    if (!isAuthorized(req.user, { allowedRoles: [ROLES.OWNER] })) {
      next(new AppError('Owner access required', 403, 'FORBIDDEN'));
      return;
    }
    next();
  };
}

/**
 * Restricts access to one of the specified roles.
 *
 * @param {string[]} allowedRoles
 * @returns {import('express').RequestHandler}
 */
export function requireRole(allowedRoles) {
  return (req, _res, next) => {
    if (!isAuthorized(req.user, { allowedRoles })) {
      next(new AppError('Insufficient role privileges', 403, 'FORBIDDEN'));
      return;
    }
    next();
  };
}

/**
 * Enforces delegated permission + optional portal/country scope checks.
 * OWNER bypasses permission/scope restrictions automatically.
 *
 * @param {string} requiredPermission
 * @param {{
 *   portal?: string,
 *   getPortal?: (req: import('express').Request) => string | undefined,
 *   getCountry?: (req: import('express').Request) => string | undefined
 * }} [scopeOptions]
 * @returns {import('express').RequestHandler}
 */
export function authorizePermission(requiredPermission, scopeOptions = {}) {
  return (req, _res, next) => {
    const portal = scopeOptions.portal ?? scopeOptions.getPortal?.(req);
    const countryCode = scopeOptions.getCountry?.(req);

    const allowed = isAuthorized(req.user, {
      allowedRoles: [ROLES.OWNER, ROLES.ADMIN],
      requiredPermission,
      portal,
      countryCode
    });

    if (!allowed) {
      next(new AppError('Access denied for requested permission or scope', 403, 'FORBIDDEN'));
      return;
    }
    next();
  };
}

/**
 * Enforces resource ownership (or OWNER override).
 *
 * @param {(req: import('express').Request) => string | undefined} getOwnerId
 * @returns {import('express').RequestHandler}
 */
export function requireOwnershipOrOwner(getOwnerId) {
  return (req, _res, next) => {
    const user = req.user;
    if (!user) {
      next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
      return;
    }
    if (user.roleCode === ROLES.OWNER) {
      next();
      return;
    }
    const resourceOwnerId = getOwnerId(req);
    if (!resourceOwnerId || resourceOwnerId !== user.id) {
      next(new AppError('You do not own this resource', 403, 'FORBIDDEN'));
      return;
    }
    next();
  };
}

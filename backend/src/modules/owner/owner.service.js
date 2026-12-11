import mongoose from 'mongoose';
import { AuditLog } from '../../models/auditLog.model.js';
import { Role } from '../../models/role.model.js';
import { Session } from '../../models/session.model.js';
import { User, toSafeUser } from '../../models/user.model.js';
import { AppError } from '../../utils/appError.js';
import { createAuditLog } from '../audit/audit.service.js';
import { hashPassword } from '../auth/auth.service.js';
import { getHierarchiesMap } from '../locations/locations.service.js';
import { ADMIN_PERMISSIONS, PORTAL_SCOPES, ROLES } from '../rbac/rbac.constants.js';

/**
 * Validates that every country code in `countries` exists in configured country hierarchies.
 *
 * @param {string[]} countries
 * @returns {Promise<string[]>}
 */
async function validateConfiguredCountries(countries = []) {
  const normalized = [...new Set(countries.map((c) => c.trim().toUpperCase()))];
  if (normalized.length === 0) {
    return normalized;
  }
  const hierarchies = await getHierarchiesMap();
  for (const code of normalized) {
    if (!hierarchies[code]) {
      throw new AppError(`Country ${code} is not configured`, 400, 'COUNTRY_NOT_CONFIGURED');
    }
  }
  return normalized;
}

/**
 * Lists all delegated ADMIN accounts (never exposes passwordHash).
 *
 * @returns {Promise<Record<string, unknown>[]>}
 */
export async function listAdmins() {
  const admins = await User.find({ roleCode: ROLES.ADMIN, isDeleted: false }).sort({ createdAt: -1 });
  return admins.map((admin) => toSafeUser(admin));
}

/**
 * Creates a new delegated ADMIN or promotes an existing standard user to ADMIN.
 * Strictly Owner-only. Cannot target an OWNER account.
 *
 * @param {{
 *   email: string,
 *   fullName: string,
 *   password?: string,
 *   permissions: string[],
 *   scope: { portals: string[], countries: string[] }
 * }} input
 * @param {{ id: string, roleCode: string }} actor
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} context
 * @returns {Promise<Record<string, unknown>>}
 */
export async function createOrPromoteAdmin(input, actor, context = {}) {
  const email = input.email.trim().toLowerCase();
  const uniquePermissions = [...new Set(input.permissions)];
  const uniquePortals = [...new Set(input.scope.portals)];
  const uniqueCountries = await validateConfiguredCountries(input.scope.countries);

  const dbSession = await mongoose.startSession();
  let resultUser;

  try {
    await dbSession.withTransaction(async () => {
      const existing = await User.findOne({ email, isDeleted: false }).session(dbSession);
      const adminRole = await Role.findOne({ code: ROLES.ADMIN }).session(dbSession).lean();

      if (existing) {
        if (existing.roleCode === ROLES.OWNER) {
          throw new AppError('OWNER account cannot be modified through Admin management', 403, 'OWNER_PROTECTED');
        }
        if (existing.roleCode === ROLES.ADMIN) {
          throw new AppError('User is already an ADMIN', 409, 'ALREADY_ADMIN');
        }

        const beforeSnapshot = {
          roleCode: existing.roleCode,
          delegatedPermissions: existing.delegatedPermissions,
          delegatedScope: existing.delegatedScope
        };

        existing.roleCode = ROLES.ADMIN;
        existing.roleId = adminRole?._id ?? existing.roleId;
        existing.delegatedPermissions = uniquePermissions;
        existing.delegatedScope = { portals: uniquePortals, countries: uniqueCountries };
        await existing.save({ session: dbSession });

        await createAuditLog({
          actorId: actor.id,
          actorRole: actor.roleCode,
          action: 'ADMIN_PROMOTED',
          resourceType: 'User',
          resourceId: existing._id.toString(),
          beforeSnapshot,
          afterSnapshot: {
            roleCode: ROLES.ADMIN,
            delegatedPermissions: uniquePermissions,
            delegatedScope: { portals: uniquePortals, countries: uniqueCountries }
          },
          ipAddress: context.ipAddress ?? null,
          userAgent: context.userAgent ?? null,
          session: dbSession
        });

        resultUser = existing;
        return;
      }

      if (!input.password) {
        throw new AppError('Password is required when creating a new ADMIN account', 400, 'PASSWORD_REQUIRED');
      }

      const passwordHash = await hashPassword(input.password);
      const [created] = await User.create(
        [
          {
            email,
            passwordHash,
            fullName: input.fullName.trim(),
            roleId: adminRole?._id ?? null,
            roleCode: ROLES.ADMIN,
            delegatedPermissions: uniquePermissions,
            delegatedScope: { portals: uniquePortals, countries: uniqueCountries },
            status: 'ACTIVE'
          }
        ],
        { session: dbSession }
      );

      await createAuditLog({
        actorId: actor.id,
        actorRole: actor.roleCode,
        action: 'ADMIN_CREATED',
        resourceType: 'User',
        resourceId: created._id.toString(),
        afterSnapshot: {
          roleCode: ROLES.ADMIN,
          delegatedPermissions: uniquePermissions,
          delegatedScope: { portals: uniquePortals, countries: uniqueCountries }
        },
        ipAddress: context.ipAddress ?? null,
        userAgent: context.userAgent ?? null,
        session: dbSession
      });

      resultUser = created;
    });
  } finally {
    await dbSession.endSession();
  }

  return toSafeUser(resultUser);
}

/**
 * Updates or revokes a delegated ADMIN's permissions, portal/country scope, or account status.
 * If `revokeAll` is true or `status` is `SUSPENDED`, all active sessions for that Admin are revoked.
 *
 * @param {string} adminId
 * @param {{
 *   permissions?: string[],
 *   scope?: { portals?: string[], countries?: string[] },
 *   status?: 'ACTIVE' | 'SUSPENDED',
 *   revokeAll?: boolean
 * }} input
 * @param {{ id: string, roleCode: string }} actor
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} context
 * @returns {Promise<Record<string, unknown>>}
 */
export async function updateAdminPermissions(adminId, input, actor, context = {}) {
  const dbSession = await mongoose.startSession();
  let updatedAdmin;

  try {
    await dbSession.withTransaction(async () => {
      const target = await User.findById(adminId).session(dbSession);
      if (!target || target.isDeleted) {
        throw new AppError('Admin user not found', 404, 'ADMIN_NOT_FOUND');
      }
      if (target.roleCode === ROLES.OWNER) {
        throw new AppError('OWNER account cannot be modified or demoted', 403, 'OWNER_PROTECTED');
      }
      if (target.roleCode !== ROLES.ADMIN) {
        throw new AppError('Target user is not an ADMIN', 400, 'NOT_AN_ADMIN');
      }

      if (target._id.toString() === actor.id) {
        throw new AppError('Owner cannot modify own role through Admin management', 400, 'SELF_MODIFICATION_DENIED');
      }
      if (typeof input.version === 'number' && target.__v !== input.version) {
        throw new AppError('Admin record was modified concurrently', 409, 'CONFLICT');
      }

      const validatedCountries =
        input.scope?.countries !== undefined
          ? await validateConfiguredCountries(input.scope.countries)
          : undefined;

      const beforeSnapshot = {
        roleCode: target.roleCode,
        status: target.status,
        delegatedPermissions: [...(target.delegatedPermissions || [])],
        delegatedScope: {
          portals: [...(target.delegatedScope?.portals || [])],
          countries: [...(target.delegatedScope?.countries || [])]
        }
      };

      if (input.revokeAll) {
        target.delegatedPermissions = [];
        target.delegatedScope = { portals: [], countries: [] };
        target.status = 'SUSPENDED';
      } else {
        if (input.permissions !== undefined) {
          target.delegatedPermissions = [...new Set(input.permissions)];
        }
        if (input.scope?.portals !== undefined) {
          target.delegatedScope.portals = [...new Set(input.scope.portals)];
        }
        if (validatedCountries !== undefined) {
          target.delegatedScope.countries = validatedCountries;
        }
        if (input.status !== undefined) {
          target.status = input.status;
        }
      }

      await target.save({ session: dbSession });

      if (target.status === 'SUSPENDED' || input.revokeAll) {
        await Session.updateMany(
          { userId: target._id, revokedAt: null },
          { $set: { revokedAt: new Date(), revokedReason: 'ADMIN_REVOKED_BY_OWNER' } },
          { session: dbSession }
        );
      }

      await createAuditLog({
        actorId: actor.id,
        actorRole: actor.roleCode,
        action: input.revokeAll ? 'ADMIN_REVOKED' : 'ADMIN_PERMISSIONS_UPDATED',
        resourceType: 'User',
        resourceId: target._id.toString(),
        beforeSnapshot,
        afterSnapshot: {
          roleCode: target.roleCode,
          status: target.status,
          delegatedPermissions: [...(target.delegatedPermissions || [])],
          delegatedScope: {
            portals: [...(target.delegatedScope?.portals || [])],
            countries: [...(target.delegatedScope?.countries || [])]
          }
        },
        metadata: { reason: input.reason || null },
        ipAddress: context.ipAddress ?? null,
        userAgent: context.userAgent ?? null,
        session: dbSession
      });

      updatedAdmin = target;
    });
  } finally {
    await dbSession.endSession();
  }

  return toSafeUser(updatedAdmin);
}

/**
 * Inspects a target Admin's permissions, scope, and permission-related audit history.
 *
 * @param {string} adminId
 * @returns {Promise<Record<string, unknown>>}
 */
export async function getAdminPermissionsDetail(adminId) {
  const target = await User.findById(adminId);
  if (!target || target.isDeleted) {
    throw new AppError('Admin user not found', 404, 'ADMIN_NOT_FOUND');
  }
  if (target.roleCode === ROLES.OWNER) {
    throw new AppError('OWNER permissions cannot be inspected or modified here', 403, 'OWNER_PROTECTED');
  }
  if (target.roleCode !== ROLES.ADMIN) {
    throw new AppError('Target user is not an ADMIN', 400, 'NOT_AN_ADMIN');
  }

  const auditLogs = await AuditLog.find({
    resourceType: 'User',
    resourceId: target._id.toString(),
    action: {
      $in: [
        'ADMIN_CREATED',
        'ADMIN_PROMOTED',
        'ADMIN_PERMISSIONS_UPDATED',
        'ADMIN_PERMISSION_GRANTED',
        'ADMIN_PERMISSION_REMOVED',
        'ADMIN_REVOKED'
      ]
    }
  })
    .select('actorRole action status beforeSnapshot afterSnapshot metadata createdAt')
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();

  return {
    admin: toSafeUser(target),
    availablePermissions: ADMIN_PERMISSIONS,
    availablePortals: PORTAL_SCOPES,
    auditLogs
  };
}

/**
 * Grants one or more permissions (and optional scope additions) to an existing Admin.
 *
 * @param {string} adminId
 * @param {{ permissions: string[], scope?: { portals?: string[], countries?: string[] }, reason?: string }} input
 * @param {{ id: string, roleCode: string }} actor
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} context
 * @returns {Promise<Record<string, unknown>>}
 */
export async function grantAdminPermissions(adminId, input, actor, context = {}) {
  const validatedCountries =
    input.scope?.countries !== undefined
      ? await validateConfiguredCountries(input.scope.countries)
      : undefined;

  const dbSession = await mongoose.startSession();
  let updatedAdmin;

  try {
    await dbSession.withTransaction(async () => {
      const target = await User.findById(adminId).session(dbSession);
      if (!target || target.isDeleted) {
        throw new AppError('Admin user not found', 404, 'ADMIN_NOT_FOUND');
      }
      if (target.roleCode === ROLES.OWNER) {
        throw new AppError('OWNER account cannot be modified', 403, 'OWNER_PROTECTED');
      }
      if (target.roleCode !== ROLES.ADMIN) {
        throw new AppError('Target user is not an ADMIN', 400, 'NOT_AN_ADMIN');
      }

      const beforeSnapshot = {
        delegatedPermissions: [...(target.delegatedPermissions || [])],
        delegatedScope: {
          portals: [...(target.delegatedScope?.portals || [])],
          countries: [...(target.delegatedScope?.countries || [])]
        }
      };

      target.delegatedPermissions = [
        ...new Set([...(target.delegatedPermissions || []), ...input.permissions])
      ];
      if (input.scope?.portals) {
        target.delegatedScope.portals = [
          ...new Set([...(target.delegatedScope?.portals || []), ...input.scope.portals])
        ];
      }
      if (validatedCountries) {
        target.delegatedScope.countries = [
          ...new Set([...(target.delegatedScope?.countries || []), ...validatedCountries])
        ];
      }

      await target.save({ session: dbSession });

      await createAuditLog({
        actorId: actor.id,
        actorRole: actor.roleCode,
        action: 'ADMIN_PERMISSION_GRANTED',
        resourceType: 'User',
        resourceId: target._id.toString(),
        beforeSnapshot,
        afterSnapshot: {
          delegatedPermissions: [...(target.delegatedPermissions || [])],
          delegatedScope: {
            portals: [...(target.delegatedScope?.portals || [])],
            countries: [...(target.delegatedScope?.countries || [])]
          }
        },
        metadata: { grantedPermissions: input.permissions, reason: input.reason || null },
        ipAddress: context.ipAddress ?? null,
        userAgent: context.userAgent ?? null,
        session: dbSession
      });

      updatedAdmin = target;
    });
  } finally {
    await dbSession.endSession();
  }

  return toSafeUser(updatedAdmin);
}

/**
 * Removes a single permission assignment from an existing Admin.
 *
 * @param {string} adminId
 * @param {string} permission
 * @param {{ reason?: string }} input
 * @param {{ id: string, roleCode: string }} actor
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} context
 * @returns {Promise<Record<string, unknown>>}
 */
export async function removeAdminPermission(adminId, permission, input, actor, context = {}) {
  const dbSession = await mongoose.startSession();
  let updatedAdmin;

  try {
    await dbSession.withTransaction(async () => {
      const target = await User.findById(adminId).session(dbSession);
      if (!target || target.isDeleted) {
        throw new AppError('Admin user not found', 404, 'ADMIN_NOT_FOUND');
      }
      if (target.roleCode === ROLES.OWNER) {
        throw new AppError('OWNER account cannot be modified', 403, 'OWNER_PROTECTED');
      }
      if (target.roleCode !== ROLES.ADMIN) {
        throw new AppError('Target user is not an ADMIN', 400, 'NOT_AN_ADMIN');
      }
      if (!(target.delegatedPermissions || []).includes(permission)) {
        throw new AppError('Permission is not currently assigned to this Admin', 404, 'PERMISSION_NOT_FOUND');
      }

      const beforeSnapshot = {
        delegatedPermissions: [...(target.delegatedPermissions || [])]
      };

      target.delegatedPermissions = (target.delegatedPermissions || []).filter((p) => p !== permission);
      await target.save({ session: dbSession });

      await createAuditLog({
        actorId: actor.id,
        actorRole: actor.roleCode,
        action: 'ADMIN_PERMISSION_REMOVED',
        resourceType: 'User',
        resourceId: target._id.toString(),
        beforeSnapshot,
        afterSnapshot: {
          delegatedPermissions: [...(target.delegatedPermissions || [])]
        },
        metadata: { removedPermission: permission, reason: input?.reason || null },
        ipAddress: context.ipAddress ?? null,
        userAgent: context.userAgent ?? null,
        session: dbSession
      });

      updatedAdmin = target;
    });
  } finally {
    await dbSession.endSession();
  }

  return toSafeUser(updatedAdmin);
}

/**
 * Revokes all active sessions for a target user (Owner security control).
 *
 * @param {string} targetUserId
 * @param {{ id: string, roleCode: string }} actor
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} context
 * @returns {Promise<{ revokedCount: number }>}
 */
export async function revokeUserSessions(targetUserId, actor, context = {}) {
  const target = await User.findById(targetUserId).lean();
  if (!target || target.isDeleted) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  const result = await Session.updateMany(
    { userId: target._id, revokedAt: null },
    { $set: { revokedAt: new Date(), revokedReason: 'REVOKED_BY_OWNER' } }
  );

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'USER_SESSIONS_REVOKED',
    resourceType: 'Session',
    resourceId: target._id.toString(),
    metadata: { revokedCount: result.modifiedCount },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return { revokedCount: result.modifiedCount };
}

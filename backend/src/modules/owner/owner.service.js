import mongoose from 'mongoose';
import { Role } from '../../models/role.model.js';
import { Session } from '../../models/session.model.js';
import { User, toSafeUser } from '../../models/user.model.js';
import { AppError } from '../../utils/appError.js';
import { createAuditLog } from '../audit/audit.service.js';
import { hashPassword } from '../auth/auth.service.js';
import { ROLES } from '../rbac/rbac.constants.js';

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
  const uniqueCountries = [...new Set(input.scope.countries.map((c) => c.toUpperCase()))];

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
        if (input.scope?.countries !== undefined) {
          target.delegatedScope.countries = [...new Set(input.scope.countries.map((c) => c.toUpperCase()))];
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
          delegatedPermissions: target.delegatedPermissions,
          delegatedScope: target.delegatedScope
        },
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

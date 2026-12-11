import mongoose from 'mongoose';
import { AuditLog } from '../../models/auditLog.model.js';
import { Employer } from '../../models/employer.model.js';
import { JobSeekerProfile } from '../../models/jobSeekerProfile.model.js';
import { Session } from '../../models/session.model.js';
import { User, toSafeUser } from '../../models/user.model.js';
import { AppError } from '../../utils/appError.js';
import { createAuditLog } from '../audit/audit.service.js';
import { ROLES } from '../rbac/rbac.constants.js';

/**
 * Enforces Owner/Admin boundaries when accessing or mutating a target user.
 *
 * @param {{ id: string, roleCode: string, delegatedScope?: { countries?: string[] } }} actor
 * @param {{ _id: mongoose.Types.ObjectId, roleCode: string, countryCode?: string | null }} target
 * @returns {void}
 */
function assertCanAccessTargetUser(actor, target) {
  if (actor.roleCode === ROLES.OWNER) {
    return;
  }

  if (target.roleCode === ROLES.OWNER) {
    throw new AppError('OWNER account cannot be accessed or modified by Admin', 403, 'OWNER_PROTECTED');
  }

  if (target.roleCode === ROLES.ADMIN) {
    throw new AppError('Admins cannot manage other Admin accounts', 403, 'ADMIN_PROTECTED');
  }

  const allowedCountries = actor.delegatedScope?.countries || [];
  if (
    allowedCountries.length > 0 &&
    target.countryCode &&
    !allowedCountries.includes(target.countryCode.toUpperCase())
  ) {
    throw new AppError(
      `Access denied outside delegated country scope for ${target.countryCode}`,
      403,
      'FORBIDDEN'
    );
  }
}

/**
 * Lists platform users with pagination, search, and filters.
 * Admins never see OWNER or ADMIN accounts.
 *
 * @param {Record<string, any>} filters
 * @param {{ id: string, roleCode: string, delegatedScope?: { countries?: string[] } }} actor
 * @returns {Promise<{ items: Record<string, unknown>[], meta: Record<string, number> }>}
 */
export async function listManagedUsers(filters = {}, actor) {
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const skip = (page - 1) * limit;

  const query = { isDeleted: false };

  if (actor.roleCode === ROLES.ADMIN) {
    if (filters.roleCode === ROLES.OWNER || filters.roleCode === ROLES.ADMIN) {
      throw new AppError('Admins cannot list OWNER or ADMIN accounts', 403, 'FORBIDDEN');
    }
    query.roleCode = filters.roleCode
      ? filters.roleCode
      : { $nin: [ROLES.OWNER, ROLES.ADMIN] };

    const allowedCountries = actor.delegatedScope?.countries || [];
    if (filters.countryCode) {
      if (allowedCountries.length > 0 && !allowedCountries.includes(filters.countryCode.toUpperCase())) {
        throw new AppError(
          `Access denied outside delegated country scope for ${filters.countryCode}`,
          403,
          'FORBIDDEN'
        );
      }
      query.countryCode = filters.countryCode.toUpperCase();
    } else if (allowedCountries.length > 0) {
      query.countryCode = { $in: allowedCountries };
    }
  } else {
    if (filters.roleCode) {
      query.roleCode = filters.roleCode;
    }
    if (filters.countryCode) {
      query.countryCode = filters.countryCode.toUpperCase();
    }
  }

  if (filters.status) {
    query.status = filters.status;
  }

  if (filters.registeredFrom || filters.registeredTo) {
    query.createdAt = {};
    if (filters.registeredFrom) {
      query.createdAt.$gte = new Date(filters.registeredFrom);
    }
    if (filters.registeredTo) {
      const end = new Date(filters.registeredTo);
      end.setHours(23, 59, 59, 999);
      query.createdAt.$lte = end;
    }
  }

  if (filters.q) {
    const escaped = String(filters.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    query.$or = [
      { fullName: { $regex: escaped, $options: 'i' } },
      { email: { $regex: escaped, $options: 'i' } }
    ];
  }

  const [users, total] = await Promise.all([
    User.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(query)
  ]);

  return {
    items: users.map(toSafeUser),
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
  };
}

/**
 * Returns safe user details, linked profile summary, active session count, and audit history.
 *
 * @param {string} targetUserId
 * @param {{ id: string, roleCode: string, delegatedScope?: { countries?: string[] } }} actor
 * @returns {Promise<Record<string, unknown>>}
 */
export async function getManagedUserDetail(targetUserId, actor) {
  const target = await User.findOne({ _id: targetUserId, isDeleted: false });
  if (!target) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  assertCanAccessTargetUser(actor, target);

  const now = new Date();
  const [activeSessionCount, auditLogs, employerProfile, seekerProfile] = await Promise.all([
    Session.countDocuments({ userId: target._id, revokedAt: null, expiresAt: { $gt: now } }),
    AuditLog.find({
      $or: [
        { actorId: target._id },
        { resourceType: 'User', resourceId: target._id.toString() }
      ]
    })
      .select('actorRole action resourceType status metadata beforeSnapshot afterSnapshot createdAt')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean(),
    target.roleCode === ROLES.EMPLOYER
      ? Employer.findOne({ userId: target._id, isDeleted: false })
          .select('companyName countryCode verificationStatus')
          .lean()
      : Promise.resolve(null),
    target.roleCode === ROLES.CANDIDATE
      ? JobSeekerProfile.findOne({ userId: target._id })
          .select('preferredCountries experienceYears')
          .lean()
      : Promise.resolve(null)
  ]);

  return {
    user: toSafeUser(target),
    linkedProfile: employerProfile || seekerProfile || null,
    activeSessionCount,
    auditLogs
  };
}

/**
 * Suspends or reactivates a user account inside a MongoDB transaction.
 * Suspension immediately revokes all active refresh sessions.
 *
 * @param {string} targetUserId
 * @param {{ status: 'ACTIVE' | 'SUSPENDED', reason?: string, version?: number }} input
 * @param {{ id: string, roleCode: string, delegatedScope?: { countries?: string[] } }} actor
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} context
 * @returns {Promise<{ user: Record<string, unknown>, revokedSessionsCount: number }>}
 */
export async function updateManagedUserStatus(targetUserId, input, actor, context = {}) {
  const dbSession = await mongoose.startSession();
  let updatedUser;
  let revokedSessionsCount = 0;

  try {
    await dbSession.withTransaction(async () => {
      const target = await User.findOne({ _id: targetUserId, isDeleted: false }).session(dbSession);
      if (!target) {
        throw new AppError('User not found', 404, 'USER_NOT_FOUND');
      }

      if (target._id.toString() === actor.id) {
        throw new AppError('You cannot suspend or modify your own account status', 400, 'CANNOT_SUSPEND_SELF');
      }

      if (target.roleCode === ROLES.OWNER) {
        throw new AppError('OWNER account cannot be suspended or modified', 403, 'OWNER_PROTECTED');
      }

      assertCanAccessTargetUser(actor, target);

      if (typeof input.version === 'number' && target.__v !== input.version) {
        throw new AppError('User record was modified concurrently. Please refresh.', 409, 'CONFLICT');
      }

      const beforeSnapshot = { status: target.status };
      target.status = input.status;
      await target.save({ session: dbSession });

      if (input.status === 'SUSPENDED') {
        const sessionRes = await Session.updateMany(
          { userId: target._id, revokedAt: null },
          { $set: { revokedAt: new Date(), revokedReason: 'ACCOUNT_SUSPENDED' } },
          { session: dbSession }
        );
        revokedSessionsCount = sessionRes.modifiedCount || 0;
      }

      await createAuditLog({
        actorId: actor.id,
        actorRole: actor.roleCode,
        action: input.status === 'SUSPENDED' ? 'USER_SUSPENDED' : 'USER_REACTIVATED',
        resourceType: 'User',
        resourceId: target._id.toString(),
        beforeSnapshot,
        afterSnapshot: { status: target.status },
        metadata: {
          reason: input.reason || null,
          revokedSessionsCount
        },
        ipAddress: context.ipAddress ?? null,
        userAgent: context.userAgent ?? null,
        session: dbSession
      });

      updatedUser = target;
    });
  } finally {
    await dbSession.endSession();
  }

  return {
    user: toSafeUser(updatedUser),
    revokedSessionsCount
  };
}

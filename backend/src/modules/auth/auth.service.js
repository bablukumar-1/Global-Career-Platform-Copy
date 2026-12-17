import crypto from 'node:crypto';
import argon2 from 'argon2';
import mongoose from 'mongoose';
import { env } from '../../config/env.js';
import { Employer } from '../../models/employer.model.js';
import { PasswordResetToken } from '../../models/passwordResetToken.model.js';
import { Role } from '../../models/role.model.js';
import { Session } from '../../models/session.model.js';
import { User, toSafeUser } from '../../models/user.model.js';
import { AppError } from '../../utils/appError.js';
import { createAuditLog } from '../audit/audit.service.js';
import { getHierarchiesMap } from '../locations/locations.service.js';
import { deliverPasswordResetToken } from './passwordResetDelivery.service.js';
import { generateOpaqueToken, hashToken, signAccessToken } from './token.service.js';

const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const LOCK_DURATION_MINUTES = 15;

/**
 * Hashes a plain-text password using Argon2id.
 *
 * @param {string} password
 * @returns {Promise<string>}
 */
export async function hashPassword(password) {
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1
  });
}

/**
 * Verifies a plain-text password against an Argon2id hash.
 *
 * @param {string} passwordHash
 * @param {string} plainPassword
 * @returns {Promise<boolean>}
 */
export async function verifyPassword(passwordHash, plainPassword) {
  return argon2.verify(passwordHash, plainPassword);
}

/**
 * Registers a new public user (CANDIDATE, EMPLOYER, FREELANCER, or CLIENT) inside a MongoDB transaction.
 * Does NOT auto-login or issue a session; the user must manually sign in afterward.
 *
 * @param {{ email: string, password: string, fullName: string, role: string, phone?: string, countryCode?: string | null }} input
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} context
 * @returns {Promise<{ user: Record<string, unknown>, message: string }>}
 */
export async function registerUser(input, context = {}) {
  const email = input.email.trim().toLowerCase();

  const existing = await User.findOne({ email }).lean();
  if (existing) {
    throw new AppError('An account with this email already exists', 409, 'EMAIL_EXISTS');
  }

  const passwordHash = await hashPassword(input.password);

  const normalizedCountry = input.countryCode ? input.countryCode.trim().toUpperCase() : null;
  if (normalizedCountry) {
    const hierarchies = await getHierarchiesMap();
    if (!hierarchies[normalizedCountry]) {
      throw new AppError(`Country ${normalizedCountry} is not configured`, 400, 'COUNTRY_NOT_CONFIGURED');
    }
  }

  const dbSession = await mongoose.startSession();
  let createdUser;

  try {
    await dbSession.withTransaction(async () => {
      const roleDoc = await Role.findOne({ code: input.role }).session(dbSession).lean();

      const [userDoc] = await User.create(
        [
          {
            email,
            passwordHash,
            fullName: input.fullName.trim(),
            phone: input.phone?.trim() || null,
            countryCode: normalizedCountry,
            roleId: roleDoc?._id ?? null,
            roleCode: input.role,
            delegatedPermissions: [],
            delegatedScope: { portals: [], countries: [] },
            status: 'ACTIVE'
          }
        ],
        { session: dbSession }
      );

      if (input.role === 'EMPLOYER') {
        const baseSlug = input.fullName
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 60) || 'employer';
        const suffix = userDoc._id.toString().slice(-6);
        await Employer.create(
          [
            {
              userId: userDoc._id,
              companyName: input.fullName.trim(),
              slug: `${baseSlug}-${suffix}`,
              countryCode: normalizedCountry || 'IN',
              contactEmail: email,
              verificationStatus: 'PENDING'
            }
          ],
          { session: dbSession }
        );
      }

      await createAuditLog({
        actorId: userDoc._id,
        actorRole: userDoc.roleCode,
        action: 'USER_REGISTERED',
        resourceType: 'User',
        resourceId: userDoc._id.toString(),
        status: 'SUCCESS',
        metadata: { roleCode: userDoc.roleCode },
        ipAddress: context.ipAddress ?? null,
        userAgent: context.userAgent ?? null,
        session: dbSession
      });

      createdUser = userDoc;
    });
  } catch (err) {
    if (err?.code === 11000) {
      throw new AppError('An account with this email already exists', 409, 'EMAIL_EXISTS');
    }
    throw err;
  } finally {
    await dbSession.endSession();
  }

  const safeUser = toSafeUser(createdUser);

  return {
    user: safeUser,
    message: 'Registration successful. Please sign in with your email and password.'
  };
}

/**
 * Authenticates a user by email and password, enforcing lockout, account status,
 * generic error messages, session creation, and audit logging.
 *
 * @param {{ email: string, password: string }} input
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} context
 * @returns {Promise<{ user: Record<string, unknown>, accessToken: string, rawRefreshToken: string }>}
 */
export async function loginUser(input, context = {}) {
  const email = input.email.trim().toLowerCase();
  const user = await User.findOne({ email, isDeleted: false }).select('+passwordHash');

  if (!user) {
    await createAuditLog({
      actorId: null,
      actorRole: 'ANONYMOUS',
      action: 'LOGIN_FAILED',
      resourceType: 'Session',
      status: 'FAILURE',
      metadata: { reason: 'INVALID_CREDENTIALS' },
      ipAddress: context.ipAddress ?? null,
      userAgent: context.userAgent ?? null
    });
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  if (user.status !== 'ACTIVE') {
    await createAuditLog({
      actorId: user._id,
      actorRole: user.roleCode,
      action: 'LOGIN_BLOCKED',
      resourceType: 'Session',
      resourceId: user._id.toString(),
      status: 'FAILURE',
      metadata: { reason: `ACCOUNT_${user.status}` },
      ipAddress: context.ipAddress ?? null,
      userAgent: context.userAgent ?? null
    });
    throw new AppError('Account is suspended or inactive', 403, 'ACCOUNT_INACTIVE');
  }

  if (user.lockUntil && user.lockUntil > new Date()) {
    await createAuditLog({
      actorId: user._id,
      actorRole: user.roleCode,
      action: 'LOGIN_LOCKED',
      resourceType: 'Session',
      resourceId: user._id.toString(),
      status: 'FAILURE',
      metadata: { reason: 'TEMPORARY_LOCKOUT' },
      ipAddress: context.ipAddress ?? null,
      userAgent: context.userAgent ?? null
    });
    throw new AppError('Too many failed login attempts. Please try again later.', 429, 'ACCOUNT_LOCKED');
  }

  const isValidPassword = await verifyPassword(user.passwordHash, input.password);
  if (!isValidPassword) {
    const nextFailedAttempts = (user.failedLoginAttempts || 0) + 1;
    const shouldLock = nextFailedAttempts >= MAX_FAILED_LOGIN_ATTEMPTS;

    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          failedLoginAttempts: shouldLock ? 0 : nextFailedAttempts,
          lockUntil: shouldLock ? new Date(Date.now() + LOCK_DURATION_MINUTES * 60 * 1000) : null
        }
      }
    );

    await createAuditLog({
      actorId: user._id,
      actorRole: user.roleCode,
      action: 'LOGIN_FAILED',
      resourceType: 'Session',
      resourceId: user._id.toString(),
      status: 'FAILURE',
      metadata: { reason: 'INVALID_CREDENTIALS', locked: shouldLock },
      ipAddress: context.ipAddress ?? null,
      userAgent: context.userAgent ?? null
    });

    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const rawRefreshToken = generateOpaqueToken(48);
  const refreshTokenHash = hashToken(rawRefreshToken);
  const tokenFamilyId = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + env.refreshTokenTtlDays * 24 * 60 * 60 * 1000);

  await User.updateOne(
    { _id: user._id },
    {
      $set: {
        failedLoginAttempts: 0,
        lockUntil: null,
        lastLoginAt: new Date()
      }
    }
  );

  await Session.create({
    userId: user._id,
    tokenFamilyId,
    refreshTokenHash,
    expiresAt,
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ? String(context.userAgent).slice(0, 512) : null
  });

  await createAuditLog({
    actorId: user._id,
    actorRole: user.roleCode,
    action: 'LOGIN_SUCCESS',
    resourceType: 'Session',
    resourceId: user._id.toString(),
    status: 'SUCCESS',
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  const safeUser = toSafeUser(user);
  const accessToken = signAccessToken({ id: safeUser.id, roleCode: user.roleCode });

  return { user: safeUser, accessToken, rawRefreshToken };
}

/**
 * Rotates a refresh token atomically and detects token reuse/replay.
 * If an already-rotated token is reused, the entire token family is revoked immediately.
 *
 * @param {string} rawRefreshToken
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} context
 * @returns {Promise<{ user: Record<string, unknown>, accessToken: string, rawRefreshToken: string }>}
 */
export async function rotateRefreshToken(rawRefreshToken, context = {}) {
  if (!rawRefreshToken) {
    throw new AppError('Refresh token is missing', 401, 'REFRESH_TOKEN_MISSING');
  }

  const presentedHash = hashToken(rawRefreshToken);
  const now = new Date();
  const nextRawToken = generateOpaqueToken(48);
  const nextHash = hashToken(nextRawToken);
  const nextExpiresAt = new Date(Date.now() + env.refreshTokenTtlDays * 24 * 60 * 60 * 1000);

  // Atomically claim the active unrevoked session so concurrent refresh requests cannot race
  const claimedSession = await Session.findOneAndUpdate(
    {
      refreshTokenHash: presentedHash,
      revokedAt: null,
      expiresAt: { $gt: now }
    },
    {
      $set: {
        revokedAt: now,
        revokedReason: 'ROTATED',
        replacedByTokenHash: nextHash
      }
    },
    { new: false }
  );

  if (!claimedSession) {
    // Check if this token was previously rotated (reuse/replay attack!)
    const reusedSession = await Session.findOne({ refreshTokenHash: presentedHash }).lean();
    if (reusedSession && reusedSession.revokedReason === 'ROTATED') {
      await Session.updateMany(
        { tokenFamilyId: reusedSession.tokenFamilyId, revokedAt: null },
        { $set: { revokedAt: now, revokedReason: 'TOKEN_REUSE_DETECTED' } }
      );
      await createAuditLog({
        actorId: reusedSession.userId,
        actorRole: 'USER',
        action: 'REFRESH_TOKEN_REUSE_DETECTED',
        resourceType: 'Session',
        resourceId: reusedSession.tokenFamilyId,
        status: 'FAILURE',
        metadata: { tokenFamilyId: reusedSession.tokenFamilyId },
        ipAddress: context.ipAddress ?? null,
        userAgent: context.userAgent ?? null
      });
      throw new AppError('Session compromised; please sign in again', 401, 'TOKEN_REUSE_DETECTED');
    }

    throw new AppError('Invalid or expired refresh token', 401, 'INVALID_REFRESH_TOKEN');
  }

  const user = await User.findById(claimedSession.userId);
  if (!user || user.isDeleted || user.status !== 'ACTIVE') {
    throw new AppError('Account is inactive or unauthorized', 401, 'ACCOUNT_INACTIVE');
  }

  await Session.create({
    userId: user._id,
    tokenFamilyId: claimedSession.tokenFamilyId,
    refreshTokenHash: nextHash,
    previousTokenHash: presentedHash,
    expiresAt: nextExpiresAt,
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ? String(context.userAgent).slice(0, 512) : null
  });

  const safeUser = toSafeUser(user);
  const accessToken = signAccessToken({ id: safeUser.id, roleCode: user.roleCode });

  return { user: safeUser, accessToken, rawRefreshToken: nextRawToken };
}

/**
 * Revokes the current refresh session on logout.
 *
 * @param {string | undefined} rawRefreshToken
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} context
 * @returns {Promise<void>}
 */
export async function logoutSession(rawRefreshToken, context = {}) {
  if (!rawRefreshToken) {
    return;
  }

  const tokenHash = hashToken(rawRefreshToken);
  const session = await Session.findOneAndUpdate(
    { refreshTokenHash: tokenHash, revokedAt: null },
    { $set: { revokedAt: new Date(), revokedReason: 'LOGOUT' } },
    { new: true }
  );

  if (session) {
    await createAuditLog({
      actorId: session.userId,
      actorRole: 'USER',
      action: 'LOGOUT',
      resourceType: 'Session',
      resourceId: session._id.toString(),
      status: 'SUCCESS',
      ipAddress: context.ipAddress ?? null,
      userAgent: context.userAgent ?? null
    });
  }
}

/**
 * Initiates a password reset without revealing whether the email exists.
 * Stores only SHA-256 hash of the one-time token with 15-minute expiry.
 *
 * @param {string} email
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} context
 * @returns {Promise<void>}
 */
export async function requestPasswordReset(email, context = {}) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail, isDeleted: false, status: 'ACTIVE' }).lean();

  if (!user) {
    return;
  }

  const now = new Date();
  const rawToken = generateOpaqueToken(32);
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + env.passwordResetTtlMinutes * 60 * 1000);

  await PasswordResetToken.updateMany(
    { userId: user._id, usedAt: null, invalidatedAt: null },
    { $set: { invalidatedAt: now } }
  );

  await PasswordResetToken.create({
    userId: user._id,
    tokenHash,
    expiresAt,
    requestedIp: context.ipAddress ?? null
  });

  await deliverPasswordResetToken({
    email: user.email,
    rawToken,
    expiresAt
  });

  await createAuditLog({
    actorId: user._id,
    actorRole: user.roleCode,
    action: 'PASSWORD_RESET_REQUESTED',
    resourceType: 'PasswordResetToken',
    resourceId: user._id.toString(),
    status: 'SUCCESS',
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });
}

/**
 * Completes a one-time password reset inside a MongoDB transaction,
 * updating passwordHash and revoking all active user sessions.
 *
 * @param {{ token: string, newPassword: string }} input
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} context
 * @returns {Promise<void>}
 */
export async function resetPasswordWithToken(input, context = {}) {
  const tokenHash = hashToken(input.token);
  const now = new Date();

  const claimedToken = await PasswordResetToken.findOneAndUpdate(
    {
      tokenHash,
      usedAt: null,
      invalidatedAt: null,
      expiresAt: { $gt: now }
    },
    { $set: { usedAt: now } },
    { new: false }
  );

  if (!claimedToken) {
    throw new AppError('Invalid or expired password reset token', 400, 'INVALID_RESET_TOKEN');
  }

  const newPasswordHash = await hashPassword(input.newPassword);
  const dbSession = await mongoose.startSession();

  try {
    await dbSession.withTransaction(async () => {
      const user = await User.findByIdAndUpdate(
        claimedToken.userId,
        {
          $set: {
            passwordHash: newPasswordHash,
            failedLoginAttempts: 0,
            lockUntil: null
          }
        },
        { new: true, session: dbSession }
      );

      if (!user || user.isDeleted) {
        throw new AppError('Account not found', 404, 'USER_NOT_FOUND');
      }

      await Session.updateMany(
        { userId: user._id, revokedAt: null },
        { $set: { revokedAt: now, revokedReason: 'PASSWORD_RESET' } },
        { session: dbSession }
      );

      await createAuditLog({
        actorId: user._id,
        actorRole: user.roleCode,
        action: 'PASSWORD_RESET_COMPLETED',
        resourceType: 'User',
        resourceId: user._id.toString(),
        status: 'SUCCESS',
        ipAddress: context.ipAddress ?? null,
        userAgent: context.userAgent ?? null,
        session: dbSession
      });
    });
  } finally {
    await dbSession.endSession();
  }
}

/**
 * Changes the authenticated user's password while keeping their active session intact.
 *
 * @param {string} userId
 * @param {{ currentPassword: string, newPassword: string }} input
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} context
 * @returns {Promise<{ message: string }>}
 */
export async function changePassword(userId, input, context = {}) {
  const user = await User.findOne({ _id: userId, isDeleted: false }).select('+passwordHash');
  if (!user) {
    throw new AppError('Account not found', 404, 'USER_NOT_FOUND');
  }
  if (user.status !== 'ACTIVE') {
    throw new AppError('Account is not active', 403, 'ACCOUNT_NOT_ACTIVE');
  }

  const validCurrent = await verifyPassword(user.passwordHash, input.currentPassword);
  if (!validCurrent) {
    throw new AppError('Current password is incorrect', 400, 'INVALID_CURRENT_PASSWORD');
  }

  const sameAsCurrent = await verifyPassword(user.passwordHash, input.newPassword);
  if (sameAsCurrent) {
    throw new AppError(
      'New password must be different from your current password',
      400,
      'SAME_PASSWORD'
    );
  }

  user.passwordHash = await hashPassword(input.newPassword);
  user.failedLoginAttempts = 0;
  user.lockUntil = null;
  await user.save();

  await createAuditLog({
    actorId: user._id,
    actorRole: user.roleCode,
    action: 'PASSWORD_CHANGED',
    resourceType: 'User',
    resourceId: user._id.toString(),
    status: 'SUCCESS',
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return { message: 'Password updated successfully.' };
}

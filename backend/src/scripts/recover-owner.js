/**
 * @fileoverview Secure CLI-only Owner Account Recovery Tool.
 * - Requires explicit `ALLOW_OWNER_RECOVERY=true` environment guard.
 * - Blocks `NODE_ENV=production` execution by default.
 * - Updates only an existing active OWNER's passwordHash, resets lockout counters,
 *   revokes all active sessions, and writes an immutable OWNER_RECOVERY_COMPLETED AuditLog
 *   inside a single MongoDB transaction.
 */

import readline from 'node:readline';
import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import { z } from 'zod';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { PasswordResetToken } from '../models/passwordResetToken.model.js';
import { Session } from '../models/session.model.js';
import { User } from '../models/user.model.js';
import { createAuditLog } from '../modules/audit/audit.service.js';
import { hashPassword } from '../modules/auth/auth.service.js';
import { ROLES } from '../modules/rbac/rbac.constants.js';

export const ownerRecoveryPasswordSchema = z
  .string()
  .min(12, 'Owner password must be at least 12 characters')
  .max(128, 'Owner password must not exceed 128 characters')
  .regex(/[A-Z]/, 'Owner password must include an uppercase letter')
  .regex(/[a-z]/, 'Owner password must include a lowercase letter')
  .regex(/[0-9]/, 'Owner password must include a number')
  .regex(/[^A-Za-z0-9]/, 'Owner password must include a special character');

/**
 * Prompts for a line of input on stdin, optionally masking echoed characters.
 *
 * @param {string} question
 * @param {boolean} [hidden=false]
 * @returns {Promise<string>}
 */
function promptLine(question, hidden = false) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout
    });

    if (!hidden) {
      rl.question(question, (answer) => {
        rl.close();
        resolve(answer);
      });
      return;
    }

    const onData = (char) => {
      const str = char.toString();
      if (str === '\r' || str === '\n' || str === '\u0004') {
        process.stdout.write('\n');
        process.stdin.off('data', onData);
      }
    };
    process.stdin.on('data', onData);

    rl._writeToOutput = function writeMasked(stringToWrite) {
      if (rl.stdoutMuted) {
        process.stdout.write('*');
      } else {
        process.stdout.write(stringToWrite);
      }
    };

    rl.stdoutMuted = false;
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer);
    });
    rl.stdoutMuted = true;
  });
}

/**
 * Finds the single active OWNER account, rejecting missing or duplicate OWNER states.
 *
 * @returns {Promise<{ _id: import('mongoose').Types.ObjectId, email: string, fullName: string }>}
 */
export async function findSingleActiveOwner() {
  const owners = await User.find({ roleCode: ROLES.OWNER, isDeleted: false })
    .select('_id email fullName status')
    .lean();

  if (owners.length === 0) {
    throw new Error('No active OWNER account found. Cannot perform Owner recovery.');
  }

  if (owners.length > 1) {
    throw new Error('Duplicate active OWNER accounts detected. Recovery aborted for safety.');
  }

  return owners[0];
}

/**
 * Performs an audited Owner password recovery inside a MongoDB transaction.
 *
 * @param {{
 *   newPassword: string,
 *   confirmPassword?: string,
 *   confirmed: boolean | string,
 *   allowOwnerRecovery?: string,
 *   nodeEnv?: string
 * }} options
 * @returns {Promise<{ status: 'RECOVERED' | 'CANCELLED', ownerId: string, email: string, sessionsRevoked: number }>}
 */
export async function recoverOwner(options) {
  const nodeEnv = options?.nodeEnv ?? process.env.NODE_ENV;
  const allowOwnerRecovery = options?.allowOwnerRecovery ?? process.env.ALLOW_OWNER_RECOVERY;

  if (nodeEnv === 'production') {
    throw new Error('Owner CLI recovery is blocked in production by default.');
  }

  if (allowOwnerRecovery !== 'true') {
    throw new Error(
      'Owner recovery requires ALLOW_OWNER_RECOVERY=true to prevent accidental execution.'
    );
  }

  const owner = await findSingleActiveOwner();

  const isConfirmed =
    options?.confirmed === true ||
    String(options?.confirmed || '')
      .trim()
      .toLowerCase() === 'yes';

  if (!isConfirmed) {
    return {
      status: 'CANCELLED',
      ownerId: owner._id.toString(),
      email: owner.email,
      sessionsRevoked: 0
    };
  }

  if (options?.confirmPassword !== undefined && options.newPassword !== options.confirmPassword) {
    throw new Error('Password confirmation does not match.');
  }

  const parsedPassword = ownerRecoveryPasswordSchema.safeParse(options?.newPassword);
  if (!parsedPassword.success) {
    const details = parsedPassword.error.issues.map((i) => i.message).join('; ');
    throw new Error(`Invalid Owner password: ${details}`);
  }

  const newPasswordHash = await hashPassword(parsedPassword.data);
  const now = new Date();
  const dbSession = await mongoose.startSession();
  let sessionsRevoked = 0;

  try {
    await dbSession.withTransaction(async () => {
      const updatedOwner = await User.findOneAndUpdate(
        { _id: owner._id, roleCode: ROLES.OWNER, isDeleted: false },
        {
          $set: {
            passwordHash: newPasswordHash,
            failedLoginAttempts: 0,
            lockUntil: null
          }
        },
        { new: true, session: dbSession }
      );

      if (!updatedOwner) {
        throw new Error('Active OWNER account no longer exists.');
      }

      const sessionResult = await Session.updateMany(
        { userId: owner._id, revokedAt: null },
        { $set: { revokedAt: now, revokedReason: 'OWNER_RECOVERY' } },
        { session: dbSession }
      );
      sessionsRevoked = sessionResult.modifiedCount ?? 0;

      await PasswordResetToken.updateMany(
        { userId: owner._id, usedAt: null, invalidatedAt: null },
        { $set: { invalidatedAt: now } },
        { session: dbSession }
      );

      await createAuditLog({
        actorId: owner._id,
        actorRole: ROLES.OWNER,
        action: 'OWNER_RECOVERY_COMPLETED',
        resourceType: 'User',
        resourceId: owner._id.toString(),
        status: 'SUCCESS',
        metadata: {
          source: 'recover-owner-script',
          sessionsRevoked
        },
        session: dbSession
      });
    });
  } finally {
    await dbSession.endSession();
  }

  return {
    status: 'RECOVERED',
    ownerId: owner._id.toString(),
    email: owner.email,
    sessionsRevoked
  };
}

/**
 * Interactive CLI entrypoint for Owner recovery.
 *
 * @returns {Promise<void>}
 */
async function run() {
  try {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Owner CLI recovery is blocked in production by default.');
    }
    if (process.env.ALLOW_OWNER_RECOVERY !== 'true') {
      throw new Error(
        'Owner recovery requires ALLOW_OWNER_RECOVERY=true to prevent accidental execution.'
      );
    }

    await connectDatabase();
    const owner = await findSingleActiveOwner();

    console.log('Active OWNER account located:');
    console.log(`- Full Name: ${owner.fullName}`);
    console.log(`- Email: ${owner.email}`);

    const confirmation = await promptLine(
      'Type "yes" to confirm password recovery and revoke all active Owner sessions: '
    );
    if (confirmation.trim().toLowerCase() !== 'yes') {
      console.log('Owner recovery cancelled. No changes were made.');
      return;
    }

    const newPassword = await promptLine(
      'New Owner password (min 12 chars, mixed case, number, symbol): ',
      true
    );
    const confirmPassword = await promptLine('Confirm new Owner password: ', true);

    const result = await recoverOwner({
      newPassword,
      confirmPassword,
      confirmed: confirmation
    });

    console.log(
      `Owner recovery ${result.status.toLowerCase()} for ${result.email}. Active sessions revoked: ${result.sessionsRevoked}.`
    );
  } catch (err) {
    console.error('Owner recovery error:', err?.message || err);
    process.exitCode = 1;
  } finally {
    await disconnectDatabase();
  }
}

const isDirectExecution =
  Boolean(process.argv[1]) && pathToFileURL(process.argv[1]).href === import.meta.url;

if (isDirectExecution) {
  void run();
}

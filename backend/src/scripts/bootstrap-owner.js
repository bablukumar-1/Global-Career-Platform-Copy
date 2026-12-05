import readline from 'node:readline';
import mongoose from 'mongoose';
import { z } from 'zod';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { Role } from '../models/role.model.js';
import { User } from '../models/user.model.js';
import { createAuditLog } from '../modules/audit/audit.service.js';
import { hashPassword } from '../modules/auth/auth.service.js';
import { ALL_ROLES, ROLES } from '../modules/rbac/rbac.constants.js';

const ownerBootstrapSchema = z.object({
  email: z.email('Valid OWNER_EMAIL is required').trim().toLowerCase().max(254),
  fullName: z.string().trim().min(2, 'OWNER_FULL_NAME must be at least 2 characters').max(120),
  password: z
    .string()
    .min(12, 'Owner password must be at least 12 characters')
    .max(128, 'Owner password must not exceed 128 characters')
    .regex(/[A-Z]/, 'Owner password must contain at least one uppercase letter')
    .regex(/[a-z]/, 'Owner password must contain at least one lowercase letter')
    .regex(/[0-9]/, 'Owner password must contain at least one number')
});

/**
 * Prompts the operator via stdin/stdout.
 *
 * @param {string} question
 * @param {boolean} [hidden=false]
 * @returns {Promise<string>}
 */
function promptLine(question, hidden = false) {
  return new Promise((resolve) => {
    if (!hidden || !process.stdin.isTTY) {
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
      rl.question(question, (answer) => {
        rl.close();
        resolve(answer);
      });
      return;
    }

    process.stdout.write(question);
    const stdin = process.stdin;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');

    let value = '';
    const onData = (ch) => {
      if (ch === '\r' || ch === '\n' || ch === '\u0004') {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener('data', onData);
        process.stdout.write('\n');
        resolve(value);
        return;
      }
      if (ch === '\u0003') {
        process.exit(1);
      }
      if (ch === '\u007f' || ch === '\b') {
        value = value.slice(0, -1);
        return;
      }
      value += ch;
    };
    stdin.on('data', onData);
  });
}

/**
 * Ensures canonical Role documents exist in the `roles` collection.
 *
 * @param {import('mongoose').ClientSession} dbSession
 * @returns {Promise<import('mongoose').Types.ObjectId | null>}
 */
async function ensureSystemRoles(dbSession) {
  let ownerRoleId = null;
  for (const code of ALL_ROLES) {
    const role = await Role.findOneAndUpdate(
      { code },
      {
        $setOnInsert: {
          code,
          name: code.charAt(0) + code.slice(1).toLowerCase(),
          isSystemRole: true
        }
      },
      { upsert: true, new: true, session: dbSession }
    );
    if (code === ROLES.OWNER) {
      ownerRoleId = role._id;
    }
  }
  return ownerRoleId;
}

/**
 * Bootstraps the initial platform OWNER account safely and idempotently.
 */
async function run() {
  try {
    await connectDatabase();
    await User.syncIndexes();

    const existingOwner = await User.findOne({ roleCode: ROLES.OWNER, isDeleted: false }).lean();
    if (existingOwner) {
      console.error('[BOOTSTRAP] Aborted: An active OWNER account already exists.');
      process.exitCode = 1;
      return;
    }

    const email = process.env.OWNER_EMAIL || (await promptLine('Owner Email: '));
    const fullName = process.env.OWNER_FULL_NAME || (await promptLine('Owner Full Name: '));
    const password =
      process.env.OWNER_PASSWORD || (await promptLine('Owner Password (min 12 chars): ', true));

    const parsed = ownerBootstrapSchema.safeParse({ email, fullName, password });
    if (!parsed.success) {
      console.error('[BOOTSTRAP] Validation failed:');
      for (const issue of parsed.error.issues) {
        console.error(`- ${issue.path.join('.')}: ${issue.message}`);
      }
      process.exitCode = 1;
      return;
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const dbSession = await mongoose.startSession();

    try {
      await dbSession.withTransaction(async () => {
        const ownerRoleId = await ensureSystemRoles(dbSession);

        const [ownerDoc] = await User.create(
          [
            {
              email: parsed.data.email,
              passwordHash,
              fullName: parsed.data.fullName,
              roleId: ownerRoleId,
              roleCode: ROLES.OWNER,
              isEmailVerified: true,
              status: 'ACTIVE'
            }
          ],
          { session: dbSession }
        );

        await createAuditLog({
          actorId: ownerDoc._id,
          actorRole: ROLES.OWNER,
          action: 'OWNER_BOOTSTRAPPED',
          resourceType: 'User',
          resourceId: ownerDoc._id.toString(),
          status: 'SUCCESS',
          metadata: { email: ownerDoc.email },
          session: dbSession
        });

        console.info(`[BOOTSTRAP] OWNER account created successfully for ${ownerDoc.email}`);
      });
    } catch (err) {
      if (err?.code === 11000) {
        console.error('[BOOTSTRAP] Aborted: Concurrent or duplicate OWNER/email detected.');
      } else {
        console.error(`[BOOTSTRAP] Failed: ${err.message}`);
      }
      process.exitCode = 1;
    } finally {
      await dbSession.endSession();
    }
  } finally {
    await disconnectDatabase();
  }
}

void run();

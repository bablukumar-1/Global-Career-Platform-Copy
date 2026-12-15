import readline from 'node:readline';
import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import { z } from 'zod';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { Role } from '../models/role.model.js';
import { User } from '../models/user.model.js';
import { createAuditLog } from '../modules/audit/audit.service.js';
import { hashPassword } from '../modules/auth/auth.service.js';
import { ALL_ROLES, ROLES } from '../modules/rbac/rbac.constants.js';

export const ownerBootstrapSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  fullName: z.string().trim().min(2).max(120),
  countryCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, 'Country code must be ISO-2')
    .default('IN'),
  password: z
    .string()
    .min(12, 'Owner password must be at least 12 characters')
    .max(128)
    .regex(/[A-Z]/, 'Owner password must include an uppercase letter')
    .regex(/[a-z]/, 'Owner password must include a lowercase letter')
    .regex(/[0-9]/, 'Owner password must include a number')
    .regex(/[^A-Za-z0-9]/, 'Owner password must include a special character')
});

/**
 * Prompts for a single line of input on stdin.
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
 * Ensures all system Role documents exist inside an active MongoDB session.
 *
 * @param {import('mongoose').ClientSession} dbSession
 * @returns {Promise<void>}
 */
async function ensureSystemRoles(dbSession) {
  for (const role of ALL_ROLES) {
    await Role.updateOne(
      { code: role.code },
      {
        $setOnInsert: {
          code: role.code,
          name: role.name,
          description: role.description,
          isSystemRole: true
        }
      },
      { upsert: true, session: dbSession }
    );
  }
}

/**
 * Creates the initial OWNER account in a local development or test database.
 * Rejects production environments and requires explicit `ALLOW_LOCAL_OWNER_INIT=true`.
 * Preserves any existing active OWNER account without overwriting credentials.
 *
 * @param {{
 *   fullName: string,
 *   email: string,
 *   password: string,
 *   countryCode?: string,
 *   allowLocalOwnerInit?: string,
 *   nodeEnv?: string
 * }} options
 * @returns {Promise<{ status: 'CREATED' | 'EXISTS', ownerId: string, email: string }>}
 */
export async function bootstrapOwner(options) {
  const nodeEnv = options?.nodeEnv ?? process.env.NODE_ENV;
  const allowLocalOwnerInit = options?.allowLocalOwnerInit ?? process.env.ALLOW_LOCAL_OWNER_INIT;

  if (nodeEnv === 'production') {
    throw new Error('Local Owner initialization is disabled when NODE_ENV=production.');
  }

  if (allowLocalOwnerInit !== 'true') {
    throw new Error(
      'Local Owner initialization requires ALLOW_LOCAL_OWNER_INIT=true to prevent accidental execution.'
    );
  }

  const parsed = ownerBootstrapSchema.safeParse({
    email: options?.email,
    fullName: options?.fullName,
    countryCode: options?.countryCode || 'IN',
    password: options?.password
  });

  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => issue.message).join('; ');
    throw new Error(`Invalid Owner bootstrap input: ${details}`);
  }

  const existingOwner = await User.findOne({ roleCode: ROLES.OWNER, isDeleted: false }).lean();
  if (existingOwner) {
    return {
      status: 'EXISTS',
      ownerId: existingOwner._id.toString(),
      email: existingOwner.email
    };
  }

  const passwordHash = await hashPassword(parsed.data.password);
  const dbSession = await mongoose.startSession();
  let createdOwner = null;

  try {
    await dbSession.withTransaction(async () => {
      await ensureSystemRoles(dbSession);

      const [userDoc] = await User.create(
        [
          {
            fullName: parsed.data.fullName,
            email: parsed.data.email,
            passwordHash,
            roleCode: ROLES.OWNER,
            countryCode: parsed.data.countryCode,
            accountStatus: 'ACTIVE',
            isEmailVerified: true,
            emailVerifiedAt: new Date()
          }
        ],
        { session: dbSession }
      );

      createdOwner = userDoc;

      await createAuditLog({
        actorId: userDoc._id,
        actorRole: ROLES.OWNER,
        action: 'OWNER_BOOTSTRAPPED',
        resourceType: 'User',
        resourceId: userDoc._id.toString(),
        afterSnapshot: {
          email: userDoc.email,
          roleCode: ROLES.OWNER,
          countryCode: userDoc.countryCode
        },
        metadata: { source: 'bootstrap-owner-script' },
        session: dbSession
      });
    });
  } finally {
    await dbSession.endSession();
  }

  return {
    status: 'CREATED',
    ownerId: createdOwner._id.toString(),
    email: createdOwner.email
  };
}

/**
 * Interactive CLI entrypoint for local Owner initialization.
 *
 * @returns {Promise<void>}
 */
async function run() {
  try {
    await connectDatabase();

    const existingOwner = await User.findOne({ roleCode: ROLES.OWNER, isDeleted: false }).lean();
    if (existingOwner) {
      console.log(`Owner account already exists (${existingOwner.email}). No changes made.`);
      return;
    }

    const fullName = await promptLine('Owner full name: ');
    const email = await promptLine('Owner email: ');
    const password = await promptLine('Owner password (min 12 chars, mixed case, number, symbol): ', true);

    const result = await bootstrapOwner({ fullName, email, password });
    console.log(`Owner bootstrap ${result.status.toLowerCase()} successfully for ${result.email}.`);
  } catch (err) {
    console.error('Owner bootstrap error:', err?.message || err);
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

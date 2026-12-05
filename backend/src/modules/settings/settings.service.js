import mongoose from 'mongoose';
import { Setting } from '../../models/setting.model.js';
import { AppError } from '../../utils/appError.js';
import { createAuditLog } from '../audit/audit.service.js';

/**
 * Lists all platform settings for the OWNER.
 * Never returns raw secrets (settings store configuration, never credentials).
 *
 * @returns {Promise<unknown[]>}
 */
export async function listSettings() {
  return Setting.find({}).sort({ key: 1 }).lean();
}

/**
 * Updates or creates a platform setting by key inside a MongoDB transaction,
 * enforcing optional OCC `version` check and writing an immutable audit log.
 *
 * @param {string} key
 * @param {{ value: unknown, description?: string, isPublic?: boolean, version?: number }} input
 * @param {{ id: string, roleCode: string }} actor
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} context
 * @returns {Promise<unknown>}
 */
export async function upsertSetting(key, input, actor, context = {}) {
  const normalizedKey = key.trim().toLowerCase();
  const dbSession = await mongoose.startSession();
  let savedSetting;

  try {
    await dbSession.withTransaction(async () => {
      const existing = await Setting.findOne({ key: normalizedKey }).session(dbSession);

      if (existing) {
        if (typeof input.version === 'number' && existing.__v !== input.version) {
          throw new AppError(
            'Setting was modified concurrently. Please refresh and try again.',
            409,
            'CONFLICT'
          );
        }

        const beforeSnapshot = {
          key: existing.key,
          isPublic: existing.isPublic,
          description: existing.description
        };

        existing.value = input.value;
        if (input.description !== undefined) {
          existing.description = input.description;
        }
        if (input.isPublic !== undefined) {
          existing.isPublic = input.isPublic;
        }
        existing.updatedBy = actor.id;

        await existing.save({ session: dbSession });

        await createAuditLog({
          actorId: actor.id,
          actorRole: actor.roleCode,
          action: 'SETTING_UPDATED',
          resourceType: 'Setting',
          resourceId: normalizedKey,
          beforeSnapshot,
          afterSnapshot: {
            key: existing.key,
            isPublic: existing.isPublic,
            description: existing.description
          },
          ipAddress: context.ipAddress ?? null,
          userAgent: context.userAgent ?? null,
          session: dbSession
        });

        savedSetting = existing.toObject();
        return;
      }

      const [created] = await Setting.create(
        [
          {
            key: normalizedKey,
            value: input.value,
            description: input.description ?? '',
            isPublic: input.isPublic ?? false,
            updatedBy: actor.id
          }
        ],
        { session: dbSession }
      );

      await createAuditLog({
        actorId: actor.id,
        actorRole: actor.roleCode,
        action: 'SETTING_CREATED',
        resourceType: 'Setting',
        resourceId: normalizedKey,
        afterSnapshot: {
          key: created.key,
          isPublic: created.isPublic,
          description: created.description
        },
        ipAddress: context.ipAddress ?? null,
        userAgent: context.userAgent ?? null,
        session: dbSession
      });

      savedSetting = created.toObject();
    });
  } finally {
    await dbSession.endSession();
  }

  return savedSetting;
}

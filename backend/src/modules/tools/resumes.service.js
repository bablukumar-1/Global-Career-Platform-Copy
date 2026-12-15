/**
 * @fileoverview Service layer for Phase 5.2 Structured Resume Builder & Management (OD-42).
 * Enforces user ownership, 5-resume cap, atomic unique default resume switching via rs0 transactions,
 * optimistic concurrency, and AuditLog recording.
 */

import mongoose from 'mongoose';
import { Resume } from '../../models/resume.model.js';
import { AppError } from '../../utils/appError.js';
import { createAuditLog } from '../audit/audit.service.js';

export const MAX_ACTIVE_RESUMES_PER_USER = 5;

/**
 * Lists active resumes belonging strictly to the authenticated user.
 */
export async function listUserResumes(userId) {
  return Resume.find({ userId, isDeleted: false })
    .sort({ isDefault: -1, updatedAt: -1 })
    .lean();
}

/**
 * Retrieves one owned resume by ID. Returns 404 for cross-user or missing resumes.
 */
export async function getUserResumeById(userId, resumeId) {
  const doc = await Resume.findOne({ _id: resumeId, userId, isDeleted: false }).lean();
  if (!doc) {
    throw new AppError('Resume not found', 404, 'RESUME_NOT_FOUND');
  }
  return doc;
}

/**
 * Creates a structured resume, enforcing MAX_ACTIVE_RESUMES_PER_USER = 5 and atomic default switching.
 */
export async function createUserResume(actor, input, context = {}) {
  const activeCount = await Resume.countDocuments({ userId: actor.id, isDeleted: false });
  if (activeCount >= MAX_ACTIVE_RESUMES_PER_USER) {
    throw new AppError(
      `Maximum of ${MAX_ACTIVE_RESUMES_PER_USER} active resumes per user reached (OD-42)`,
      409,
      'RESUME_LIMIT_REACHED'
    );
  }

  const shouldBeDefault = Boolean(input.isDefault) || activeCount === 0;
  const session = await mongoose.startSession();
  let created;

  try {
    await session.withTransaction(async () => {
      if (shouldBeDefault) {
        await Resume.updateMany(
          { userId: actor.id, isDeleted: false, isDefault: true },
          { $set: { isDefault: false } },
          { session }
        );
      }
      const [doc] = await Resume.create(
        [
          {
            ...input,
            userId: actor.id,
            isDefault: shouldBeDefault
          }
        ],
        { session }
      );
      created = doc.toObject();
    });
  } finally {
    await session.endSession();
  }

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'RESUME_CREATED',
    resourceType: 'Resume',
    resourceId: created._id.toString(),
    metadata: { portal: 'TOOLS', isDefault: created.isDefault },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return created;
}

/**
 * Updates an owned resume with OCC and atomic default switching.
 */
export async function updateUserResume(actor, resumeId, input, context = {}) {
  const existing = await Resume.findOne({ _id: resumeId, userId: actor.id, isDeleted: false });
  if (!existing) {
    throw new AppError('Resume not found', 404, 'RESUME_NOT_FOUND');
  }
  if (input.version !== undefined && existing.__v !== input.version) {
    throw new AppError('Resume was modified concurrently. Please refresh.', 409, 'CONFLICT_VERSION');
  }

  const session = await mongoose.startSession();
  let updated;

  try {
    await session.withTransaction(async () => {
      if (input.isDefault) {
        await Resume.updateMany(
          { userId: actor.id, _id: { $ne: existing._id }, isDeleted: false, isDefault: true },
          { $set: { isDefault: false } },
          { session }
        );
      }

      const doc = await Resume.findOne({ _id: existing._id, userId: actor.id, isDeleted: false }).session(session);
      doc.title = input.title;
      doc.templateKey = input.templateKey;
      doc.personalInfo = input.personalInfo;
      doc.summary = input.summary;
      doc.careerObjective = input.careerObjective ?? '';
      doc.strengths = input.strengths ?? [];
      doc.experience = input.experience;
      doc.education = input.education;
      doc.skills = input.skills;
      doc.skillGroups = input.skillGroups ?? { technical: [], soft: [], proficiencies: [] };
      doc.projects = input.projects;
      doc.certifications = input.certifications;
      doc.certificationItems = input.certificationItems ?? [];
      doc.languages = input.languages;
      doc.awards = input.awards ?? [];
      doc.achievements = input.achievements ?? [];
      doc.volunteer = input.volunteer ?? [];
      doc.internships = input.internships ?? [];
      doc.publications = input.publications ?? [];
      doc.interests = input.interests ?? [];
      doc.referencesText = input.referencesText ?? '';
      doc.customSections = input.customSections ?? [];
      if (input.designSettings) doc.designSettings = input.designSettings;
      if (input.sectionOrder) doc.sectionOrder = input.sectionOrder;
      if (input.hiddenSections) doc.hiddenSections = input.hiddenSections;
      if (input.isDefault !== undefined) doc.isDefault = input.isDefault;
      await doc.save({ session });
      updated = doc.toObject();
    });
  } finally {
    await session.endSession();
  }

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'RESUME_UPDATED',
    resourceType: 'Resume',
    resourceId: updated._id.toString(),
    metadata: { portal: 'TOOLS' },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return updated;
}

/**
 * Atomically marks an owned resume as the user's sole default resume.
 */
export async function setDefaultUserResume(actor, resumeId, context = {}) {
  const existing = await Resume.findOne({ _id: resumeId, userId: actor.id, isDeleted: false }).lean();
  if (!existing) {
    throw new AppError('Resume not found', 404, 'RESUME_NOT_FOUND');
  }

  const session = await mongoose.startSession();
  let updated;
  try {
    await session.withTransaction(async () => {
      await Resume.updateMany(
        { userId: actor.id, isDeleted: false, isDefault: true },
        { $set: { isDefault: false } },
        { session }
      );
      updated = await Resume.findOneAndUpdate(
        { _id: resumeId, userId: actor.id, isDeleted: false },
        { $set: { isDefault: true }, $inc: { __v: 1 } },
        { session, new: true }
      ).lean();
    });
  } finally {
    await session.endSession();
  }

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'RESUME_DEFAULT_SET',
    resourceType: 'Resume',
    resourceId: resumeId,
    metadata: { portal: 'TOOLS' },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return updated;
}

/**
 * Soft-deletes an owned resume.
 */
export async function deleteUserResume(actor, resumeId, context = {}) {
  const existing = await Resume.findOne({ _id: resumeId, userId: actor.id, isDeleted: false });
  if (!existing) {
    throw new AppError('Resume not found', 404, 'RESUME_NOT_FOUND');
  }
  existing.isDeleted = true;
  existing.isDefault = false;
  existing.deletedAt = new Date();
  await existing.save();

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'RESUME_DELETED',
    resourceType: 'Resume',
    resourceId: resumeId,
    metadata: { portal: 'TOOLS' },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return { deleted: true, id: resumeId };
}

/**
 * Duplicates an owned resume, enforcing MAX_ACTIVE_RESUMES_PER_USER = 5 and setting isDefault = false.
 *
 * @param {{ id: string, roleCode: string }} actor
 * @param {string} resumeId
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} [context]
 * @returns {Promise<Record<string, unknown>>}
 */
export async function duplicateUserResume(actor, resumeId, context = {}) {
  const activeCount = await Resume.countDocuments({ userId: actor.id, isDeleted: false });
  if (activeCount >= MAX_ACTIVE_RESUMES_PER_USER) {
    throw new AppError(
      `Maximum of ${MAX_ACTIVE_RESUMES_PER_USER} active resumes per user reached (OD-42)`,
      409,
      'RESUME_LIMIT_REACHED'
    );
  }

  const source = await Resume.findOne({ _id: resumeId, userId: actor.id, isDeleted: false }).lean();
  if (!source) {
    throw new AppError('Resume not found', 404, 'RESUME_NOT_FOUND');
  }

  const baseTitle = `${source.title} (Copy)`.slice(0, 120);
  const { _id, __v, createdAt, updatedAt, isDefault, isDeleted, deletedAt, ...rest } = source;

  const [createdDoc] = await Resume.create([
    {
      ...rest,
      userId: actor.id,
      title: baseTitle,
      isDefault: false,
      isDeleted: false,
      deletedAt: null
    }
  ]);

  const duplicated = createdDoc.toObject();

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'RESUME_DUPLICATED',
    resourceType: 'Resume',
    resourceId: duplicated._id.toString(),
    metadata: { portal: 'TOOLS', sourceResumeId: resumeId },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return duplicated;
}

/**
 * @fileoverview Service layer for Phase 4.2 Freelance Project Posting, Pre-Moderation & Discovery.
 * Enforces OD-13 (portal gating), OD-15 (pre-moderation), OD-18 (contact privacy),
 * OD-24 (lightweight ClientProfile), OD-25 (public non-contact detail), OD-26 (closed/expired detail),
 * OCC concurrency, soft deletion, and Admin country/portal scopes.
 */

import crypto from 'node:crypto';
import { Category } from '../../models/category.model.js';
import { ClientProfile } from '../../models/clientProfile.model.js';
import { FreelanceProject } from '../../models/freelanceProject.model.js';
import { Location } from '../../models/location.model.js';
import { Skill } from '../../models/skill.model.js';
import { User } from '../../models/user.model.js';
import { AppError } from '../../utils/appError.js';
import { sanitizeJobHtml, stripHtmlToText } from '../../utils/htmlSanitizer.js';
import { createAuditLog } from '../audit/audit.service.js';
import { notifyMatchingSubscribers } from '../alerts/alertMatcher.service.js';
import { ROLES } from '../rbac/rbac.constants.js';

/**
 * Enforces Admin country scope on FREELANCE project moderation/deletion.
 * OWNER bypasses country restrictions.
 *
 * @param {{ roleCode?: string, delegatedScope?: { countries?: string[] } }} actor
 * @param {string} countryCode
 * @returns {void}
 */
function assertFreelanceCountryScope(actor, countryCode) {
  if (actor.roleCode === ROLES.OWNER) return;
  const scopedCountries = actor.delegatedScope?.countries || [];
  if (scopedCountries.length > 0 && !scopedCountries.includes(countryCode)) {
    throw new AppError(
      'You do not have permission for this country scope',
      403,
      'COUNTRY_SCOPE_DENIED'
    );
  }
}

/**
 * Generates a URL-safe unique slug from project title.
 *
 * @param {string} title
 * @returns {string}
 */
function generateProjectSlug(title) {
  const base = String(title || 'project')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'project';
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base}-${suffix}`;
}

/**
 * Validates referenced FREELANCE category, skills, and location against countryCode.
 *
 * @param {{ categoryId: string, skillIds: string[], countryCode: string, locationId?: string | null }} input
 * @returns {Promise<void>}
 */
async function validateProjectReferences(input) {
  const category = await Category.findOne({
    _id: input.categoryId,
    isActive: true,
    $or: [{ portalScope: { $size: 0 } }, { portalScope: 'FREELANCE' }]
  })
    .select('_id')
    .lean();

  if (!category) {
    throw new AppError(
      'Category must be active and valid for the FREELANCE portal',
      400,
      'INVALID_CATEGORY'
    );
  }

  const uniqueSkillIds = [...new Set(input.skillIds.map(String))];
  const skillsCount = await Skill.countDocuments({
    _id: { $in: uniqueSkillIds },
    isActive: true
  });
  if (skillsCount !== uniqueSkillIds.length) {
    throw new AppError('One or more selected skills are invalid or inactive', 400, 'INVALID_SKILLS');
  }

  if (input.locationId) {
    const loc = await Location.findOne({ _id: input.locationId, isActive: true })
      .select('countryCode')
      .lean();
    if (!loc) {
      throw new AppError('Selected location was not found or is inactive', 400, 'INVALID_LOCATION');
    }
    if (loc.countryCode !== input.countryCode) {
      throw new AppError(
        'Selected location does not belong to the chosen countryCode',
        400,
        'LOCATION_COUNTRY_MISMATCH'
      );
    }
  }
}

/**
 * Validates ClientProfile location reference if provided.
 *
 * @param {string} countryCode
 * @param {string | null | undefined} locationId
 * @returns {Promise<void>}
 */
async function validateClientLocation(countryCode, locationId) {
  if (!locationId) return;
  const loc = await Location.findOne({ _id: locationId, isActive: true })
    .select('countryCode')
    .lean();
  if (!loc) {
    throw new AppError('Selected location was not found or is inactive', 400, 'INVALID_LOCATION');
  }
  if (loc.countryCode !== countryCode) {
    throw new AppError(
      'Selected location does not belong to the chosen countryCode',
      400,
      'LOCATION_COUNTRY_MISMATCH'
    );
  }
}

/**
 * Strips private client contact fields from public project DTOs (OD-18, OD-25, OD-26).
 *
 * @param {Record<string, any>} doc
 * @returns {Record<string, any>}
 */
export function toPublicProjectDto(doc) {
  const now = Date.now();
  const isExpired = Boolean(doc.deadlineAt && new Date(doc.deadlineAt).getTime() <= now);
  const isClosedOrExpired = doc.projectStatus !== 'OPEN' || isExpired;

  const clientProfile = doc.clientProfileId && typeof doc.clientProfileId === 'object'
    ? doc.clientProfileId
    : null;
  const clientUser = doc.clientId && typeof doc.clientId === 'object' ? doc.clientId : null;

  return {
    id: doc._id?.toString(),
    title: doc.title,
    slug: doc.slug,
    description: doc.description,
    requirements: doc.requirements || '',
    deliverables: doc.deliverables || '',
    category: doc.categoryId && typeof doc.categoryId === 'object'
      ? { id: doc.categoryId._id?.toString() ?? doc.categoryId.id, name: doc.categoryId.name, slug: doc.categoryId.slug }
      : null,
    skills: Array.isArray(doc.skillIds)
      ? doc.skillIds
          .filter((s) => s && typeof s === 'object')
          .map((s) => ({ id: s._id?.toString() ?? s.id, name: s.name, slug: s.slug }))
      : [],
    pricingType: doc.pricingType,
    budgetMin: doc.budgetMin,
    budgetMax: doc.budgetMax,
    currency: doc.currency,
    experienceLevel: doc.experienceLevel,
    estimatedDuration: doc.estimatedDuration,
    deadlineAt: doc.deadlineAt ?? null,
    workMode: doc.workMode,
    countryCode: doc.countryCode,
    location: doc.locationId && typeof doc.locationId === 'object'
      ? {
          id: doc.locationId._id?.toString() ?? doc.locationId.id,
          name: doc.locationId.name,
          slug: doc.locationId.slug,
          levelKey: doc.locationId.levelKey,
          countryCode: doc.locationId.countryCode
        }
      : null,
    projectStatus: doc.projectStatus,
    isExpired,
    isClosedOrExpired,
    closedAt: doc.closedAt ?? null,
    closedReason: doc.closedReason ?? null,
    proposalCount: doc.proposalCount ?? 0,
    publishedAt: doc.publishedAt ?? null,
    updatedAt: doc.updatedAt,
    clientSummary: {
      displayName: clientProfile?.displayName || clientUser?.fullName || 'Verified Client',
      clientType: clientProfile?.clientType || 'INDIVIDUAL',
      companyName: clientProfile?.clientType === 'COMPANY' ? clientProfile.companyName || null : null,
      countryCode: clientProfile?.countryCode || doc.countryCode,
      bio: clientProfile?.bio || '',
      websiteUrl: clientProfile?.websiteUrl || null,
      completedProjectsCount: clientProfile?.completedProjectsCount ?? 0,
      ratingAverage: clientProfile?.ratingAverage ?? 0,
      ratingCount: clientProfile?.ratingCount ?? 0
    }
  };
}

/**
 * Concurrency-safe auto-initialization of lightweight ClientProfile (OD-24).
 *
 * @param {{ id: string, fullName?: string, countryCode?: string }} user
 * @returns {Promise<Record<string, any>>}
 */
export async function getOrInitClientProfile(user) {
  let profile = await ClientProfile.findOne({ userId: user.id, isDeleted: false })
    .populate('locationId', 'name slug levelKey countryCode')
    .lean();

  if (profile) {
    return profile;
  }

  const dbUser = await User.findById(user.id).select('fullName countryCode').lean();
  const displayName = (dbUser?.fullName || user.fullName || 'Client').trim().slice(0, 120);
  const countryCode = (dbUser?.countryCode || user.countryCode || 'US').toUpperCase();

  try {
    profile = await ClientProfile.findOneAndUpdate(
      { userId: user.id },
      {
        $setOnInsert: {
          userId: user.id,
          displayName: displayName.length >= 2 ? displayName : 'Client',
          clientType: 'INDIVIDUAL',
          companyName: null,
          countryCode: /^[A-Z]{2}$/.test(countryCode) ? countryCode : 'US',
          locationId: null,
          bio: '',
          websiteUrl: null,
          isDeleted: false,
          deletedAt: null
        }
      },
      { upsert: true, new: true }
    )
      .populate('locationId', 'name slug levelKey countryCode')
      .lean();
    return profile;
  } catch (err) {
    if (err?.code === 11000) {
      return ClientProfile.findOne({ userId: user.id, isDeleted: false })
        .populate('locationId', 'name slug levelKey countryCode')
        .lean();
    }
    throw err;
  }
}

/**
 * Updates authenticated Client's inline ClientProfile (OD-24). No separate pre-moderation required.
 *
 * @param {{ id: string, roleCode: string, fullName?: string, countryCode?: string }} actor
 * @param {Record<string, any>} input
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} [context]
 */
export async function updateOwnClientProfile(actor, input, context = {}) {
  const existing = await getOrInitClientProfile(actor);
  await validateClientLocation(input.countryCode, input.locationId);

  const doc = await ClientProfile.findOne({ _id: existing._id, userId: actor.id, isDeleted: false });
  if (!doc) {
    throw new AppError('Client profile not found', 404, 'CLIENT_PROFILE_NOT_FOUND');
  }

  if (input.version !== undefined && doc.__v !== input.version) {
    throw new AppError(
      'Client profile was modified concurrently. Please refresh.',
      409,
      'CONFLICT_VERSION'
    );
  }

  const before = {
    displayName: doc.displayName,
    clientType: doc.clientType,
    companyName: doc.companyName,
    countryCode: doc.countryCode
  };

  doc.displayName = input.displayName;
  doc.clientType = input.clientType;
  doc.companyName = input.clientType === 'COMPANY' ? input.companyName ?? null : null;
  doc.countryCode = input.countryCode;
  doc.locationId = input.locationId ?? null;
  doc.bio = input.bio ? stripHtmlToText(input.bio).slice(0, 2000) : '';
  doc.websiteUrl = input.websiteUrl ?? null;

  await doc.save();

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'CLIENT_PROFILE_UPDATED',
    resourceType: 'ClientProfile',
    resourceId: doc._id.toString(),
    beforeSnapshot: before,
    afterSnapshot: {
      displayName: doc.displayName,
      clientType: doc.clientType,
      companyName: doc.companyName,
      countryCode: doc.countryCode
    },
    metadata: { portal: 'FREELANCE', countryCode: doc.countryCode },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return ClientProfile.findById(doc._id)
    .populate('locationId', 'name slug levelKey countryCode')
    .lean();
}

/**
 * Creates a new FreelanceProject for authenticated CLIENT (DRAFT or PENDING_REVIEW).
 *
 * @param {{ id: string, roleCode: string, fullName?: string, countryCode?: string }} actor
 * @param {Record<string, any>} input
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} [context]
 */
export async function createClientProject(actor, input, context = {}) {
  await validateProjectReferences(input);
  const clientProfile = await getOrInitClientProfile(actor);

  const sanitizedDescription = sanitizeJobHtml(input.description);
  if (stripHtmlToText(sanitizedDescription).length < 50) {
    throw new AppError(
      'Project description must contain at least 50 characters of plain text',
      400,
      'DESCRIPTION_TOO_SHORT'
    );
  }
  const sanitizedRequirements = input.requirements ? sanitizeJobHtml(input.requirements) : '';
  const sanitizedDeliverables = input.deliverables ? sanitizeJobHtml(input.deliverables) : '';

  const moderationStatus = input.submitForReview ? 'PENDING_REVIEW' : 'DRAFT';
  const now = new Date();

  const created = await FreelanceProject.create({
    clientId: actor.id,
    clientProfileId: clientProfile._id,
    title: input.title,
    slug: generateProjectSlug(input.title),
    description: sanitizedDescription,
    requirements: sanitizedRequirements,
    deliverables: sanitizedDeliverables,
    categoryId: input.categoryId,
    skillIds: [...new Set(input.skillIds)],
    pricingType: input.pricingType,
    budgetMin: input.budgetMin,
    budgetMax: input.budgetMax,
    currency: input.currency,
    experienceLevel: input.experienceLevel,
    estimatedDuration: input.estimatedDuration,
    deadlineAt: input.deadlineAt ?? null,
    workMode: input.workMode,
    countryCode: input.countryCode,
    locationId: input.locationId ?? null,
    moderationStatus,
    projectStatus: 'OPEN',
    submittedAt: input.submitForReview ? now : null
  });

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: input.submitForReview ? 'FREELANCE_PROJECT_SUBMITTED' : 'FREELANCE_PROJECT_CREATED_DRAFT',
    resourceType: 'FreelanceProject',
    resourceId: created._id.toString(),
    beforeSnapshot: null,
    afterSnapshot: {
      title: created.title,
      moderationStatus: created.moderationStatus,
      projectStatus: created.projectStatus,
      countryCode: created.countryCode
    },
    metadata: { portal: 'FREELANCE', countryCode: created.countryCode, slug: created.slug },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return getClientProjectById(created._id.toString(), actor);
}

/**
 * Lists projects owned by the authenticated CLIENT.
 *
 * @param {string} clientId
 * @param {{ moderationStatus?: string, projectStatus?: string, q?: string, page?: number, limit?: number }} filters
 */
export async function listClientProjects(clientId, filters = {}) {
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(filters.limit) || 20));
  const skip = (page - 1) * limit;

  const query = { clientId, isDeleted: false };
  if (filters.moderationStatus) query.moderationStatus = filters.moderationStatus;
  if (filters.projectStatus) query.projectStatus = filters.projectStatus;
  if (filters.q) {
    const escaped = String(filters.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    query.title = { $regex: escaped, $options: 'i' };
  }

  const [items, total] = await Promise.all([
    FreelanceProject.find(query)
      .populate('categoryId', 'name slug')
      .populate('skillIds', 'name slug')
      .populate('locationId', 'name slug levelKey countryCode')
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    FreelanceProject.countDocuments(query)
  ]);

  return {
    items,
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
  };
}

/**
 * Retrieves a single project owned by the authenticated CLIENT.
 *
 * @param {string} projectId
 * @param {{ id: string }} actor
 */
export async function getClientProjectById(projectId, actor) {
  const project = await FreelanceProject.findOne({
    _id: projectId,
    clientId: actor.id,
    isDeleted: false
  })
    .populate('categoryId', 'name slug')
    .populate('skillIds', 'name slug')
    .populate('locationId', 'name slug levelKey countryCode')
    .populate('clientProfileId', 'displayName clientType companyName countryCode bio websiteUrl completedProjectsCount ratingAverage ratingCount')
    .lean();

  if (!project) {
    throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  }

  return project;
}

/**
 * Updates an owned FreelanceProject.
 * Per OD-15, editing core public fields on an APPROVED project moves it back to PENDING_REVIEW.
 *
 * @param {string} projectId
 * @param {{ id: string, roleCode: string }} actor
 * @param {Record<string, any>} input
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} [context]
 */
export async function updateClientProject(projectId, actor, input, context = {}) {
  const project = await FreelanceProject.findOne({
    _id: projectId,
    clientId: actor.id,
    isDeleted: false
  });

  if (!project) {
    throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  }

  if (project.projectStatus !== 'OPEN') {
    throw new AppError(
      'Only OPEN projects can be edited',
      400,
      'PROJECT_NOT_EDITABLE'
    );
  }

  if (project.moderationStatus === 'HIDDEN') {
    throw new AppError(
      'Hidden projects cannot be edited directly. Contact platform moderation.',
      403,
      'PROJECT_HIDDEN'
    );
  }

  if (input.version !== undefined && project.__v !== input.version) {
    throw new AppError('Project was modified concurrently. Please refresh.', 409, 'CONFLICT_VERSION');
  }

  await validateProjectReferences(input);

  const sanitizedDescription = sanitizeJobHtml(input.description);
  if (stripHtmlToText(sanitizedDescription).length < 50) {
    throw new AppError(
      'Project description must contain at least 50 characters of plain text',
      400,
      'DESCRIPTION_TOO_SHORT'
    );
  }
  const sanitizedRequirements = input.requirements ? sanitizeJobHtml(input.requirements) : '';
  const sanitizedDeliverables = input.deliverables ? sanitizeJobHtml(input.deliverables) : '';

  const before = {
    title: project.title,
    moderationStatus: project.moderationStatus,
    budgetMin: project.budgetMin,
    budgetMax: project.budgetMax
  };

  project.title = input.title;
  project.description = sanitizedDescription;
  project.requirements = sanitizedRequirements;
  project.deliverables = sanitizedDeliverables;
  project.categoryId = input.categoryId;
  project.skillIds = [...new Set(input.skillIds)];
  project.pricingType = input.pricingType;
  project.budgetMin = input.budgetMin;
  project.budgetMax = input.budgetMax;
  project.currency = input.currency;
  project.experienceLevel = input.experienceLevel;
  project.estimatedDuration = input.estimatedDuration;
  project.deadlineAt = input.deadlineAt ?? null;
  project.workMode = input.workMode;
  project.countryCode = input.countryCode;
  project.locationId = input.locationId ?? null;

  // OD-15: Editing an approved project returns it to PENDING_REVIEW; rejected edits remain REJECTED until explicitly resubmitted or kept editable
  if (project.moderationStatus === 'APPROVED') {
    project.moderationStatus = 'PENDING_REVIEW';
    project.submittedAt = new Date();
  }

  await project.save();

  if (project.moderationStatus === 'APPROVED' && project.projectStatus === 'OPEN') {
    void notifyMatchingSubscribers({
      portalCode: 'FREELANCE',
      targetType: 'FREELANCE_PROJECT',
      targetId: project._id,
      title: project.title,
      countryCode: project.countryCode,
      categoryId: project.categoryId ?? null,
      actionRoute: `/freelance/projects/${project.slug}`
    }).catch(() => {});
  }

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'FREELANCE_PROJECT_UPDATED',
    resourceType: 'FreelanceProject',
    resourceId: project._id.toString(),
    beforeSnapshot: before,
    afterSnapshot: {
      title: project.title,
      moderationStatus: project.moderationStatus,
      budgetMin: project.budgetMin,
      budgetMax: project.budgetMax
    },
    metadata: { portal: 'FREELANCE', countryCode: project.countryCode },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return getClientProjectById(project._id.toString(), actor);
}

/**
 * Submits a DRAFT or REJECTED project to PENDING_REVIEW (OD-15).
 *
 * @param {string} projectId
 * @param {{ id: string, roleCode: string }} actor
 * @param {{ version?: number }} [input]
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} [context]
 */
export async function submitClientProject(projectId, actor, input = {}, context = {}) {
  const project = await FreelanceProject.findOne({
    _id: projectId,
    clientId: actor.id,
    isDeleted: false
  });

  if (!project) {
    throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  }

  if (input.version !== undefined && project.__v !== input.version) {
    throw new AppError('Project was modified concurrently. Please refresh.', 409, 'CONFLICT_VERSION');
  }

  if (project.projectStatus !== 'OPEN') {
    throw new AppError('Closed or non-open projects cannot be submitted', 400, 'INVALID_PROJECT_STATUS');
  }

  if (!['DRAFT', 'REJECTED'].includes(project.moderationStatus)) {
    throw new AppError(
      'Only DRAFT or REJECTED projects can be submitted for review',
      400,
      'INVALID_MODERATION_TRANSITION'
    );
  }

  if (project.deadlineAt && project.deadlineAt.getTime() <= Date.now()) {
    throw new AppError('Deadline must be in the future before submitting', 400, 'DEADLINE_IN_PAST');
  }

  const before = { moderationStatus: project.moderationStatus };
  project.moderationStatus = 'PENDING_REVIEW';
  project.rejectionReason = null;
  project.submittedAt = new Date();
  await project.save();

  if (project.moderationStatus === 'APPROVED' && project.projectStatus === 'OPEN') {
    void notifyMatchingSubscribers({
      portalCode: 'FREELANCE',
      targetType: 'FREELANCE_PROJECT',
      targetId: project._id,
      title: project.title,
      countryCode: project.countryCode,
      categoryId: project.categoryId ?? null,
      actionRoute: `/freelance/projects/${project.slug}`
    }).catch(() => {});
  }

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: before.moderationStatus === 'REJECTED' ? 'FREELANCE_PROJECT_RESUBMITTED' : 'FREELANCE_PROJECT_SUBMITTED',
    resourceType: 'FreelanceProject',
    resourceId: project._id.toString(),
    beforeSnapshot: before,
    afterSnapshot: { moderationStatus: project.moderationStatus },
    metadata: { portal: 'FREELANCE', countryCode: project.countryCode },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return getClientProjectById(project._id.toString(), actor);
}

/**
 * Closes/withdraws an OPEN project owned by the Client (OD-26).
 *
 * @param {string} projectId
 * @param {{ id: string, roleCode: string }} actor
 * @param {{ reason?: string, version?: number }} [input]
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} [context]
 */
export async function closeClientProject(projectId, actor, input = {}, context = {}) {
  const project = await FreelanceProject.findOne({
    _id: projectId,
    clientId: actor.id,
    isDeleted: false
  });

  if (!project) {
    throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  }

  if (input.version !== undefined && project.__v !== input.version) {
    throw new AppError('Project was modified concurrently. Please refresh.', 409, 'CONFLICT_VERSION');
  }

  if (project.projectStatus === 'CLOSED' || project.projectStatus === 'CANCELLED') {
    throw new AppError('Project is already closed', 400, 'ALREADY_CLOSED');
  }

  if (project.projectStatus !== 'OPEN') {
    throw new AppError('Only OPEN projects can be closed via this action', 400, 'INVALID_PROJECT_STATUS');
  }

  const before = { projectStatus: project.projectStatus };
  project.projectStatus = 'CLOSED';
  project.closedAt = new Date();
  project.closedReason = input.reason ? stripHtmlToText(input.reason).slice(0, 500) : null;
  await project.save();

  if (project.moderationStatus === 'APPROVED' && project.projectStatus === 'OPEN') {
    void notifyMatchingSubscribers({
      portalCode: 'FREELANCE',
      targetType: 'FREELANCE_PROJECT',
      targetId: project._id,
      title: project.title,
      countryCode: project.countryCode,
      categoryId: project.categoryId ?? null,
      actionRoute: `/freelance/projects/${project.slug}`
    }).catch(() => {});
  }

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'FREELANCE_PROJECT_CLOSED',
    resourceType: 'FreelanceProject',
    resourceId: project._id.toString(),
    beforeSnapshot: before,
    afterSnapshot: { projectStatus: project.projectStatus, closedReason: project.closedReason },
    metadata: { portal: 'FREELANCE', countryCode: project.countryCode },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return getClientProjectById(project._id.toString(), actor);
}

/**
 * Public discovery listing for approved, open, non-expired, non-deleted projects (OD-18, OD-25, OD-26).
 *
 * @param {Record<string, any>} filters
 */
export async function listPublicProjects(filters = {}) {
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(30, Math.max(1, Number(filters.limit) || 12));
  const skip = (page - 1) * limit;
  const now = new Date();

  const activeClientIds = await User.find({
    roleCode: ROLES.CLIENT,
    status: 'ACTIVE',
    isDeleted: false
  }).distinct('_id');

  if (activeClientIds.length === 0) {
    return { items: [], meta: { page, limit, total: 0, totalPages: 1 } };
  }

  const andClauses = [
    { isDeleted: false },
    { moderationStatus: 'APPROVED' },
    { projectStatus: 'OPEN' },
    { clientId: { $in: activeClientIds } },
    { $or: [{ deadlineAt: null }, { deadlineAt: { $gt: now } }] }
  ];

  if (filters.countryCode) andClauses.push({ countryCode: filters.countryCode });
  if (filters.categoryId) andClauses.push({ categoryId: filters.categoryId });
  if (Array.isArray(filters.skillIds) && filters.skillIds.length > 0) {
    andClauses.push({ skillIds: { $in: filters.skillIds } });
  }
  if (filters.pricingType) andClauses.push({ pricingType: filters.pricingType });
  if (filters.experienceLevel) andClauses.push({ experienceLevel: filters.experienceLevel });
  if (filters.workMode) andClauses.push({ workMode: filters.workMode });
  if (filters.currency) andClauses.push({ currency: filters.currency });
  if (filters.minBudget !== undefined) andClauses.push({ budgetMax: { $gte: filters.minBudget } });
  if (filters.maxBudget !== undefined) andClauses.push({ budgetMin: { $lte: filters.maxBudget } });

  if (filters.locationId) {
    const subtreeIds = await Location.find({
      isActive: true,
      $or: [{ _id: filters.locationId }, { ancestorIds: filters.locationId }]
    }).distinct('_id');
    if (subtreeIds.length === 0) {
      return { items: [], meta: { page, limit, total: 0, totalPages: 1 } };
    }
    andClauses.push({ locationId: { $in: subtreeIds } });
  }

  if (filters.q) {
    const escaped = String(filters.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = { $regex: escaped, $options: 'i' };
    const matchedSkillIds = await Skill.find({ name: regex, isActive: true }).distinct('_id');
    andClauses.push({
      $or: [
        { title: regex },
        { description: regex },
        ...(matchedSkillIds.length > 0 ? [{ skillIds: { $in: matchedSkillIds } }] : [])
      ]
    });
  }

  const query = { $and: andClauses };

  let sortStage = { publishedAt: -1, updatedAt: -1 };
  if (filters.sort === 'budget_desc') sortStage = { budgetMax: -1, publishedAt: -1 };
  else if (filters.sort === 'budget_asc') sortStage = { budgetMin: 1, publishedAt: -1 };
  else if (filters.sort === 'deadline_asc') sortStage = { deadlineAt: 1, publishedAt: -1 };

  const [items, total] = await Promise.all([
    FreelanceProject.find(query)
      .populate('categoryId', 'name slug')
      .populate('skillIds', 'name slug')
      .populate('locationId', 'name slug levelKey countryCode')
      .populate('clientProfileId', 'displayName clientType companyName countryCode bio websiteUrl completedProjectsCount ratingAverage ratingCount')
      .populate('clientId', 'fullName')
      .sort(sortStage)
      .skip(skip)
      .limit(limit)
      .lean(),
    FreelanceProject.countDocuments(query)
  ]);

  return {
    items: items.map(toPublicProjectDto),
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
  };
}

/**
 * Public project detail by slug (OD-18, OD-25, OD-26).
 * HIDDEN, DRAFT, PENDING_REVIEW, REJECTED, and soft-deleted projects return 404.
 * Closed/expired approved projects remain accessible with closedOrExpired flags.
 *
 * @param {string} slug
 */
export async function getPublicProjectBySlug(slug) {
  const project = await FreelanceProject.findOne({
    slug: slug.toLowerCase(),
    isDeleted: false,
    moderationStatus: 'APPROVED'
  })
    .populate('categoryId', 'name slug')
    .populate('skillIds', 'name slug')
    .populate('locationId', 'name slug levelKey countryCode')
    .populate('clientProfileId', 'displayName clientType companyName countryCode bio websiteUrl completedProjectsCount ratingAverage ratingCount')
    .populate('clientId', 'fullName status isDeleted')
    .lean();

  if (!project || !project.clientId || project.clientId.isDeleted || project.clientId.status !== 'ACTIVE') {
    throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  }

  return toPublicProjectDto(project);
}

/**
 * Lists FreelanceProjects for Admin/Owner moderation queue with country scope enforcement.
 *
 * @param {Record<string, any>} filters
 * @param {{ roleCode: string, delegatedScope?: { countries?: string[] } }} actor
 */
export async function listAdminProjects(filters = {}, actor) {
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(filters.limit) || 20));
  const skip = (page - 1) * limit;

  const query = { isDeleted: false };

  if (actor.roleCode === ROLES.ADMIN) {
    const scopedCountries = actor.delegatedScope?.countries || [];
    if (filters.countryCode) {
      assertFreelanceCountryScope(actor, filters.countryCode);
      query.countryCode = filters.countryCode;
    } else if (scopedCountries.length > 0) {
      query.countryCode = { $in: scopedCountries };
    }
  } else if (filters.countryCode) {
    query.countryCode = filters.countryCode;
  }

  if (filters.moderationStatus) query.moderationStatus = filters.moderationStatus;
  if (filters.projectStatus) query.projectStatus = filters.projectStatus;

  if (filters.q) {
    const escaped = String(filters.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    query.$or = [{ title: { $regex: escaped, $options: 'i' } }, { slug: { $regex: escaped, $options: 'i' } }];
  }

  const [items, total] = await Promise.all([
    FreelanceProject.find(query)
      .populate('categoryId', 'name slug')
      .populate('skillIds', 'name slug')
      .populate('locationId', 'name slug levelKey countryCode')
      .populate('clientProfileId', 'displayName clientType companyName countryCode')
      .populate('clientId', 'fullName email status countryCode')
      .sort({ submittedAt: -1, updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    FreelanceProject.countDocuments(query)
  ]);

  return {
    items: items.map((doc) => ({
      ...doc,
      client: doc.clientId && typeof doc.clientId === 'object'
        ? {
            id: doc.clientId._id?.toString(),
            fullName: doc.clientId.fullName,
            email: doc.clientId.email,
            status: doc.clientId.status,
            countryCode: doc.clientId.countryCode ?? null
          }
        : null,
      clientId: doc.clientId?._id?.toString() ?? doc.clientId?.toString()
    })),
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
  };
}

/**
 * Moderates a FreelanceProject (APPROVE, REJECT, HIDE, RESTORE) per OD-15.
 *
 * @param {string} projectId
 * @param {{ action: 'APPROVE' | 'REJECT' | 'HIDE' | 'RESTORE', note?: string, version?: number }} input
 * @param {{ id: string, roleCode: string, delegatedScope?: { countries?: string[] } }} actor
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} [context]
 */
export async function moderateFreelanceProject(projectId, input, actor, context = {}) {
  const project = await FreelanceProject.findOne({ _id: projectId, isDeleted: false });
  if (!project) {
    throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  }

  assertFreelanceCountryScope(actor, project.countryCode);

  if (input.version !== undefined && project.__v !== input.version) {
    throw new AppError('Project was modified concurrently. Please refresh.', 409, 'CONFLICT_VERSION');
  }

  const now = new Date();
  const before = {
    moderationStatus: project.moderationStatus,
    rejectionReason: project.rejectionReason
  };

  if (input.action === 'APPROVE') {
    if (project.moderationStatus === 'DRAFT') {
      throw new AppError('Cannot approve a draft project that has not been submitted', 400, 'PROJECT_IS_DRAFT');
    }
    project.moderationStatus = 'APPROVED';
    project.rejectionReason = null;
    project.moderationNote = input.note || 'Approved';
    if (!project.publishedAt) project.publishedAt = now;
  } else if (input.action === 'REJECT') {
    project.moderationStatus = 'REJECTED';
    project.rejectionReason = input.note;
    project.moderationNote = input.note;
  } else if (input.action === 'HIDE') {
    project.moderationStatus = 'HIDDEN';
    project.moderationNote = input.note || 'Hidden by moderator';
  } else if (input.action === 'RESTORE') {
    project.moderationStatus = project.publishedAt ? 'APPROVED' : 'PENDING_REVIEW';
    project.rejectionReason = null;
    project.moderationNote = input.note || 'Restored by moderator';
  }

  project.moderatedBy = actor.id;
  project.moderatedAt = now;
  await project.save();

  if (project.moderationStatus === 'APPROVED' && project.projectStatus === 'OPEN') {
    void notifyMatchingSubscribers({
      portalCode: 'FREELANCE',
      targetType: 'FREELANCE_PROJECT',
      targetId: project._id,
      title: project.title,
      countryCode: project.countryCode,
      categoryId: project.categoryId ?? null,
      actionRoute: `/freelance/projects/${project.slug}`
    }).catch(() => {});
  }

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: `FREELANCE_PROJECT_MODERATE_${input.action}`,
    resourceType: 'FreelanceProject',
    resourceId: project._id.toString(),
    beforeSnapshot: before,
    afterSnapshot: {
      moderationStatus: project.moderationStatus,
      rejectionReason: project.rejectionReason
    },
    metadata: {
      portal: 'FREELANCE',
      countryCode: project.countryCode,
      slug: project.slug
    },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return project.toObject();
}

/**
 * Soft-deletes a FreelanceProject by Owner or authorized Admin (`freelance:delete`).
 *
 * @param {string} projectId
 * @param {{ id: string, roleCode: string, delegatedScope?: { countries?: string[] } }} actor
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} [context]
 */
export async function softDeleteFreelanceProject(projectId, actor, context = {}) {
  const project = await FreelanceProject.findOne({ _id: projectId, isDeleted: false });
  if (!project) {
    throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  }

  assertFreelanceCountryScope(actor, project.countryCode);

  const before = {
    isDeleted: project.isDeleted,
    moderationStatus: project.moderationStatus,
    projectStatus: project.projectStatus
  };

  project.isDeleted = true;
  project.deletedAt = new Date();
  project.moderatedBy = actor.id;
  project.moderatedAt = new Date();
  await project.save();

  if (project.moderationStatus === 'APPROVED' && project.projectStatus === 'OPEN') {
    void notifyMatchingSubscribers({
      portalCode: 'FREELANCE',
      targetType: 'FREELANCE_PROJECT',
      targetId: project._id,
      title: project.title,
      countryCode: project.countryCode,
      categoryId: project.categoryId ?? null,
      actionRoute: `/freelance/projects/${project.slug}`
    }).catch(() => {});
  }

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'FREELANCE_PROJECT_DELETED',
    resourceType: 'FreelanceProject',
    resourceId: project._id.toString(),
    beforeSnapshot: before,
    afterSnapshot: { isDeleted: project.isDeleted },
    metadata: {
      portal: 'FREELANCE',
      countryCode: project.countryCode,
      slug: project.slug
    },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return { deleted: true, id: project._id.toString() };
}

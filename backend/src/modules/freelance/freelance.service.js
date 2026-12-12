/**
 * @fileoverview Service layer for Phase 4.1 Freelancer Profiles & Public Directory.
 * Enforces OD-13 (disabled portal), OD-18 (contact privacy), OD-22 (pre-moderation),
 * OD-23 (HTTPS media URLs), OCC concurrency, soft deletion, and Admin country/portal scopes.
 */

import { Category } from '../../models/category.model.js';
import { FreelancerProfile } from '../../models/freelancerProfile.model.js';
import { Location } from '../../models/location.model.js';
import { Skill } from '../../models/skill.model.js';
import { User } from '../../models/user.model.js';
import { AppError } from '../../utils/appError.js';
import { sanitizeJobHtml, stripHtmlToText } from '../../utils/htmlSanitizer.js';
import { createAuditLog } from '../audit/audit.service.js';
import { ROLES } from '../rbac/rbac.constants.js';

const RESERVED_USERNAMES = new Set([
  'admin',
  'owner',
  'me',
  'profile',
  'profiles',
  'freelancer',
  'freelancers',
  'client',
  'clients',
  'project',
  'projects',
  'search',
  'settings',
  'api',
  'auth',
  'dashboard',
  'null',
  'undefined'
]);

/**
 * Evaluates server-side profile completeness required before public listing or approval.
 *
 * @param {Record<string, any>} profile
 * @returns {{ isComplete: boolean, missingFields: string[] }}
 */
export function evaluateFreelancerCompleteness(profile) {
  const missingFields = [];

  if (!profile.displayName || String(profile.displayName).trim().length < 2) {
    missingFields.push('displayName');
  }
  if (!profile.username || !/^[a-z0-9][a-z0-9-]{2,39}$/.test(String(profile.username))) {
    missingFields.push('username');
  }
  if (!profile.headline || String(profile.headline).trim().length < 10) {
    missingFields.push('headline');
  }
  const plainBio = stripHtmlToText(profile.bio || '');
  if (!plainBio || plainBio.length < 50) {
    missingFields.push('bio');
  }
  if (!profile.countryCode || !/^[A-Z]{2}$/.test(String(profile.countryCode))) {
    missingFields.push('countryCode');
  }
  if (!Array.isArray(profile.categoryIds) || profile.categoryIds.length < 1) {
    missingFields.push('categoryIds');
  }
  if (!Array.isArray(profile.skillIds) || profile.skillIds.length < 1) {
    missingFields.push('skillIds');
  }

  const pricingModel = profile.pricingModel || 'HOURLY';
  if (
    (pricingModel === 'HOURLY' || pricingModel === 'BOTH') &&
    (profile.hourlyRate === null || profile.hourlyRate === undefined)
  ) {
    missingFields.push('hourlyRate');
  }
  if (
    (pricingModel === 'FIXED' || pricingModel === 'BOTH') &&
    (profile.fixedStartingPrice === null || profile.fixedStartingPrice === undefined)
  ) {
    missingFields.push('fixedStartingPrice');
  }

  return {
    isComplete: missingFields.length === 0,
    missingFields
  };
}

/**
 * Strips private user and internal moderation fields from public freelancer payloads (OD-18).
 *
 * @param {Record<string, any>} doc
 * @returns {Record<string, any>}
 */
export function toPublicFreelancerDto(doc) {
  return {
    id: doc._id?.toString(),
    username: doc.username,
    displayName: doc.displayName,
    profilePhotoUrl: doc.profilePhotoUrl ?? null,
    headline: doc.headline,
    bio: doc.bio,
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
    experienceYears: doc.experienceYears ?? 0,
    categories: Array.isArray(doc.categoryIds)
      ? doc.categoryIds
          .filter((c) => c && typeof c === 'object')
          .map((c) => ({ id: c._id?.toString() ?? c.id, name: c.name, slug: c.slug }))
      : [],
    skills: Array.isArray(doc.skillIds)
      ? doc.skillIds
          .filter((s) => s && typeof s === 'object')
          .map((s) => ({ id: s._id?.toString() ?? s.id, name: s.name, slug: s.slug }))
      : [],
    languages: doc.languages || [],
    pricingModel: doc.pricingModel,
    hourlyRate: doc.hourlyRate ?? null,
    fixedStartingPrice: doc.fixedStartingPrice ?? null,
    currency: doc.currency,
    availabilityStatus: doc.availabilityStatus,
    portfolioItems: doc.portfolioItems || [],
    education: doc.education || [],
    certifications: doc.certifications || [],
    completedProjectsCount: doc.completedProjectsCount ?? 0,
    ratingAverage: doc.ratingAverage ?? 0,
    ratingCount: doc.ratingCount ?? 0,
    updatedAt: doc.updatedAt
  };
}

/**
 * Verifies delegated ADMIN country scope for Freelance profiles.
 *
 * @param {{ roleCode: string, delegatedScope?: { countries?: string[] } }} actor
 * @param {string} countryCode
 */
function assertFreelanceCountryScope(actor, countryCode) {
  if (actor.roleCode === ROLES.OWNER) {
    return;
  }
  const allowedCountries = actor.delegatedScope?.countries || [];
  if (!allowedCountries.includes(String(countryCode).toUpperCase())) {
    throw new AppError(
      `Admin does not have delegated country scope for ${countryCode}`,
      403,
      'COUNTRY_SCOPE_DENIED'
    );
  }
}

/**
 * Checks if a candidate username is valid, unreserved, and available.
 *
 * @param {string} username
 * @param {string | null} [excludeUserId]
 * @returns {Promise<{ available: boolean, reason?: string }>}
 */
export async function checkFreelancerUsernameAvailability(username, excludeUserId = null) {
  const normalized = String(username || '').trim().toLowerCase();
  if (RESERVED_USERNAMES.has(normalized)) {
    return { available: false, reason: 'This username is reserved by the platform' };
  }

  const query = { username: normalized };
  if (excludeUserId) {
    query.userId = { $ne: excludeUserId };
  }

  const existing = await FreelancerProfile.findOne(query).select('_id').lean();
  if (existing) {
    return { available: false, reason: 'Username is already taken' };
  }
  return { available: true };
}

/**
 * Retrieves the authenticated FREELANCER's own profile and completeness breakdown.
 *
 * @param {string} userId
 * @returns {Promise<{ profile: Record<string, any> | null, missingFields: string[] }>}
 */
export async function getOwnFreelancerProfile(userId) {
  const profile = await FreelancerProfile.findOne({ userId, isDeleted: false })
    .populate('locationId', 'name slug levelKey levelDepth countryCode')
    .populate('categoryIds', 'name slug')
    .populate('skillIds', 'name slug')
    .lean();

  if (!profile) {
    return { profile: null, missingFields: [] };
  }

  const { missingFields } = evaluateFreelancerCompleteness(profile);
  return { profile, missingFields };
}

/**
 * Validates referenced Location, Category (FREELANCE-scoped), and Skill documents.
 *
 * @param {Record<string, any>} input
 */
async function validateProfileReferences(input) {
  if (input.locationId) {
    const loc = await Location.findOne({
      _id: input.locationId,
      countryCode: input.countryCode,
      isDeleted: false
    })
      .select('_id')
      .lean();
    if (!loc) {
      throw new AppError(
        'Selected location does not match countryCode or does not exist',
        400,
        'INVALID_LOCATION'
      );
    }
  }

  if (input.categoryIds?.length > 0) {
    const validCategories = await Category.countDocuments({
      _id: { $in: input.categoryIds },
      isDeleted: false,
      isActive: true,
      portalScope: 'FREELANCE'
    });
    if (validCategories !== new Set(input.categoryIds).size) {
      throw new AppError(
        'One or more categories are invalid or not enabled for Freelancing',
        400,
        'INVALID_CATEGORIES'
      );
    }
  }

  if (input.skillIds?.length > 0) {
    const validSkills = await Skill.countDocuments({
      _id: { $in: input.skillIds },
      isDeleted: false,
      isActive: true
    });
    if (validSkills !== new Set(input.skillIds).size) {
      throw new AppError('One or more skills are invalid or inactive', 400, 'INVALID_SKILLS');
    }
  }
}

/**
 * Creates or updates the authenticated FREELANCER's profile.
 * Enforces OD-22 pre-moderation, OD-23 HTTPS URLs, HTML sanitization, and OCC.
 *
 * @param {string} userId
 * @param {Record<string, any>} input
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} [context]
 * @returns {Promise<{ profile: Record<string, any>, missingFields: string[] }>}
 */
export async function upsertOwnFreelancerProfile(userId, input, context = {}) {
  const normalizedUsername = input.username.toLowerCase();
  if (RESERVED_USERNAMES.has(normalizedUsername)) {
    throw new AppError('This username is reserved by the platform', 400, 'RESERVED_USERNAME');
  }

  const usernameTaken = await FreelancerProfile.findOne({
    username: normalizedUsername,
    userId: { $ne: userId }
  })
    .select('_id')
    .lean();
  if (usernameTaken) {
    throw new AppError('Username is already taken', 409, 'USERNAME_TAKEN');
  }

  await validateProfileReferences(input);

  const sanitizedBio = sanitizeJobHtml(input.bio || '');
  const sanitizedPortfolio = (input.portfolioItems || []).map((item) => ({
    ...item,
    description: sanitizeJobHtml(item.description || '')
  }));

  let existing = await FreelancerProfile.findOne({ userId });
  if (existing && existing.isDeleted) {
    throw new AppError('Profile has been deleted and cannot be modified', 403, 'PROFILE_DELETED');
  }

  if (existing && input.version !== undefined && existing.__v !== input.version) {
    throw new AppError(
      'Profile was modified concurrently. Please refresh and retry.',
      409,
      'CONFLICT_VERSION'
    );
  }

  const now = new Date();
  const payload = {
    username: normalizedUsername,
    displayName: input.displayName,
    profilePhotoUrl: input.profilePhotoUrl ?? null,
    headline: input.headline || '',
    bio: sanitizedBio,
    countryCode: input.countryCode,
    locationId: input.locationId ?? null,
    experienceYears: input.experienceYears ?? 0,
    categoryIds: Array.from(new Set(input.categoryIds || [])),
    skillIds: Array.from(new Set(input.skillIds || [])),
    languages: input.languages || [],
    pricingModel: input.pricingModel,
    hourlyRate: input.hourlyRate ?? null,
    fixedStartingPrice: input.fixedStartingPrice ?? null,
    currency: input.currency,
    availabilityStatus: input.availabilityStatus,
    portfolioItems: sanitizedPortfolio,
    education: input.education || [],
    certifications: input.certifications || []
  };

  if (input.isPublic !== undefined) {
    payload.isPublic = input.isPublic;
  }

  const { isComplete, missingFields } = evaluateFreelancerCompleteness(payload);
  payload.isComplete = isComplete;

  if (input.submitForReview && !isComplete) {
    throw new AppError(
      `Complete required fields before submitting for moderation: ${missingFields.join(', ')}`,
      400,
      'PROFILE_INCOMPLETE'
    );
  }

  const beforeSnapshot = existing
    ? {
        username: existing.username,
        moderationStatus: existing.moderationStatus,
        isPublic: existing.isPublic,
        isComplete: existing.isComplete
      }
    : null;

  let action = 'FREELANCER_PROFILE_CREATED';
  let savedProfile;

  if (!existing) {
    savedProfile = await FreelancerProfile.create({
      userId,
      ...payload,
      moderationStatus: 'PENDING_REVIEW',
      submittedAt: isComplete ? now : null
    });
  } else {
    action = 'FREELANCER_PROFILE_UPDATED';
    const corePublicChanged =
      existing.displayName !== payload.displayName ||
      existing.username !== payload.username ||
      existing.headline !== payload.headline ||
      existing.bio !== payload.bio ||
      existing.profilePhotoUrl !== payload.profilePhotoUrl;

    Object.assign(existing, payload);

    // Pre-moderation policy (OD-22): rejected edits or core public edits require review.
    if (existing.moderationStatus === 'REJECTED' || input.submitForReview) {
      existing.moderationStatus = 'PENDING_REVIEW';
      existing.rejectionReason = null;
      existing.submittedAt = isComplete ? now : existing.submittedAt;
      action = 'FREELANCER_PROFILE_SUBMITTED';
    } else if (existing.moderationStatus === 'APPROVED' && corePublicChanged) {
      existing.moderationStatus = 'PENDING_REVIEW';
      existing.submittedAt = isComplete ? now : existing.submittedAt;
      action = 'FREELANCER_PROFILE_RESUBMITTED';
    } else if (!existing.submittedAt && isComplete) {
      existing.submittedAt = now;
    }

    savedProfile = await existing.save();
  }

  await createAuditLog({
    actorId: userId,
    actorRole: ROLES.FREELANCER,
    action,
    resourceType: 'FreelancerProfile',
    resourceId: savedProfile._id.toString(),
    beforeSnapshot,
    afterSnapshot: {
      username: savedProfile.username,
      moderationStatus: savedProfile.moderationStatus,
      isPublic: savedProfile.isPublic,
      isComplete: savedProfile.isComplete
    },
    metadata: { portal: 'FREELANCE', countryCode: savedProfile.countryCode },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  const hydrated = await getOwnFreelancerProfile(userId);
  return hydrated;
}

/**
 * Updates visibility (`isPublic`) or `availabilityStatus` on own profile.
 *
 * @param {string} userId
 * @param {{ isPublic?: boolean, availabilityStatus?: string, version?: number }} input
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} [context]
 */
export async function updateOwnFreelancerVisibility(userId, input, context = {}) {
  const profile = await FreelancerProfile.findOne({ userId, isDeleted: false });
  if (!profile) {
    throw new AppError('Freelancer profile not found. Create your profile first.', 404, 'PROFILE_NOT_FOUND');
  }

  if (input.version !== undefined && profile.__v !== input.version) {
    throw new AppError('Profile version mismatch. Refresh and try again.', 409, 'CONFLICT_VERSION');
  }

  if (input.isPublic === true && !profile.isComplete) {
    throw new AppError(
      'Complete all required profile sections before making your profile public.',
      400,
      'PROFILE_INCOMPLETE'
    );
  }

  const before = {
    isPublic: profile.isPublic,
    availabilityStatus: profile.availabilityStatus
  };

  if (input.isPublic !== undefined) {
    profile.isPublic = input.isPublic;
  }
  if (input.availabilityStatus !== undefined) {
    profile.availabilityStatus = input.availabilityStatus;
  }

  await profile.save();

  await createAuditLog({
    actorId: userId,
    actorRole: ROLES.FREELANCER,
    action: 'FREELANCER_PROFILE_VISIBILITY_UPDATED',
    resourceType: 'FreelancerProfile',
    resourceId: profile._id.toString(),
    beforeSnapshot: before,
    afterSnapshot: {
      isPublic: profile.isPublic,
      availabilityStatus: profile.availabilityStatus
    },
    metadata: { portal: 'FREELANCE', countryCode: profile.countryCode },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return getOwnFreelancerProfile(userId);
}

/**
 * Submits a complete draft or rejected profile explicitly for Admin/Owner pre-moderation.
 *
 * @param {string} userId
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} [context]
 */
export async function submitOwnFreelancerProfile(userId, context = {}) {
  const profile = await FreelancerProfile.findOne({ userId, isDeleted: false });
  if (!profile) {
    throw new AppError('Freelancer profile not found', 404, 'PROFILE_NOT_FOUND');
  }

  const { isComplete, missingFields } = evaluateFreelancerCompleteness(profile);
  if (!isComplete) {
    throw new AppError(
      `Complete required fields before submitting: ${missingFields.join(', ')}`,
      400,
      'PROFILE_INCOMPLETE'
    );
  }

  const beforeStatus = profile.moderationStatus;
  profile.isComplete = true;
  profile.moderationStatus = 'PENDING_REVIEW';
  profile.rejectionReason = null;
  profile.submittedAt = new Date();
  await profile.save();

  await createAuditLog({
    actorId: userId,
    actorRole: ROLES.FREELANCER,
    action: 'FREELANCER_PROFILE_SUBMITTED',
    resourceType: 'FreelancerProfile',
    resourceId: profile._id.toString(),
    beforeSnapshot: { moderationStatus: beforeStatus },
    afterSnapshot: { moderationStatus: profile.moderationStatus },
    metadata: { portal: 'FREELANCE', countryCode: profile.countryCode },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return getOwnFreelancerProfile(userId);
}

/**
 * Lists approved, complete, public, non-suspended Freelancer profiles for the Public Directory.
 *
 * @param {Record<string, any>} filters
 * @returns {Promise<{ items: Record<string, any>[], meta: Record<string, number> }>}
 */
export async function listPublicFreelancers(filters = {}) {
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(30, Math.max(1, Number(filters.limit) || 12));
  const skip = (page - 1) * limit;

  // Exclude profiles belonging to suspended or deleted users.
  const activeUsers = await User.find({
    roleCode: ROLES.FREELANCER,
    status: 'ACTIVE',
    isDeleted: false
  })
    .select('_id')
    .lean();

  const activeUserIds = activeUsers.map((u) => u._id);
  if (activeUserIds.length === 0) {
    return { items: [], meta: { page, limit, total: 0, totalPages: 1 } };
  }

  const query = {
    isDeleted: false,
    isPublic: true,
    isComplete: true,
    moderationStatus: 'APPROVED',
    userId: { $in: activeUserIds }
  };

  if (filters.countryCode) {
    query.countryCode = filters.countryCode.toUpperCase();
  }
  if (filters.locationId) {
    const childLocations = await Location.find({
      $or: [{ _id: filters.locationId }, { ancestorIds: filters.locationId }],
      isDeleted: false
    })
      .select('_id')
      .lean();
    query.locationId = { $in: childLocations.map((l) => l._id) };
  }
  if (filters.categoryId) {
    query.categoryIds = filters.categoryId;
  }
  if (filters.skillIds) {
    const ids = String(filters.skillIds)
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^[0-9a-fA-F]{24}$/.test(s))
      .slice(0, 10);
    if (ids.length > 0) {
      query.skillIds = { $in: ids };
    }
  }
  if (filters.minExperience !== undefined || filters.maxExperience !== undefined) {
    query.experienceYears = {};
    if (filters.minExperience !== undefined) {
      query.experienceYears.$gte = Number(filters.minExperience);
    }
    if (filters.maxExperience !== undefined) {
      query.experienceYears.$lte = Number(filters.maxExperience);
    }
  }
  if (filters.availabilityStatus) {
    query.availabilityStatus = filters.availabilityStatus;
  }
  if (filters.currency) {
    query.currency = filters.currency;
  }
  if (filters.maxRate !== undefined) {
    const maxRate = Number(filters.maxRate);
    query.$and = query.$and || [];
    query.$and.push({
      $or: [
        { hourlyRate: { $ne: null, $lte: maxRate } },
        { fixedStartingPrice: { $ne: null, $lte: maxRate } }
      ]
    });
  }
  if (filters.q) {
    const escaped = String(filters.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const matchedSkills = await Skill.find({
      name: { $regex: escaped, $options: 'i' },
      isDeleted: false
    })
      .select('_id')
      .limit(25)
      .lean();
    const orClauses = [
      { displayName: { $regex: escaped, $options: 'i' } },
      { username: { $regex: escaped, $options: 'i' } },
      { headline: { $regex: escaped, $options: 'i' } },
      { bio: { $regex: escaped, $options: 'i' } }
    ];
    if (matchedSkills.length > 0) {
      orClauses.push({ skillIds: { $in: matchedSkills.map((s) => s._id) } });
    }
    query.$and = query.$and || [];
    query.$and.push({ $or: orClauses });
  }

  let sortSpec = { updatedAt: -1 };
  if (filters.sort === 'experience_desc') {
    sortSpec = { experienceYears: -1, updatedAt: -1 };
  } else if (filters.sort === 'rate_asc') {
    sortSpec = { hourlyRate: 1, fixedStartingPrice: 1, updatedAt: -1 };
  } else if (filters.sort === 'rate_desc') {
    sortSpec = { hourlyRate: -1, fixedStartingPrice: -1, updatedAt: -1 };
  } else if (filters.sort === 'rating_desc') {
    sortSpec = { ratingAverage: -1, ratingCount: -1, updatedAt: -1 };
  }

  const [items, total] = await Promise.all([
    FreelancerProfile.find(query)
      .populate('locationId', 'name slug levelKey countryCode')
      .populate('categoryIds', 'name slug')
      .populate('skillIds', 'name slug')
      .sort(sortSpec)
      .skip(skip)
      .limit(limit)
      .lean(),
    FreelancerProfile.countDocuments(query)
  ]);

  return {
    items: items.map(toPublicFreelancerDto),
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
  };
}

/**
 * Retrieves a single public Freelancer profile by username (respecting OD-18 & suspension).
 *
 * @param {string} username
 * @returns {Promise<Record<string, any>>}
 */
export async function getPublicFreelancerByUsername(username) {
  const profile = await FreelancerProfile.findOne({
    username: String(username).toLowerCase(),
    isDeleted: false,
    isPublic: true,
    isComplete: true,
    moderationStatus: 'APPROVED'
  })
    .populate('locationId', 'name slug levelKey countryCode')
    .populate('categoryIds', 'name slug')
    .populate('skillIds', 'name slug')
    .lean();

  if (!profile) {
    throw new AppError('Freelancer profile not found', 404, 'FREELANCER_NOT_FOUND');
  }

  const ownerUser = await User.findOne({
    _id: profile.userId,
    roleCode: ROLES.FREELANCER,
    status: 'ACTIVE',
    isDeleted: false
  })
    .select('_id')
    .lean();

  if (!ownerUser) {
    throw new AppError('Freelancer profile not found', 404, 'FREELANCER_NOT_FOUND');
  }

  return toPublicFreelancerDto(profile);
}

/**
 * Lists Freelancer profiles for Owner/Admin moderation within delegated scopes.
 *
 * @param {Record<string, any>} filters
 * @param {{ roleCode: string, delegatedScope?: { countries?: string[] } }} actor
 */
export async function listAdminFreelancerProfiles(filters = {}, actor) {
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(filters.limit) || 20));
  const skip = (page - 1) * limit;

  const query = { isDeleted: false };

  if (actor.roleCode === ROLES.ADMIN) {
    const allowedCountries = actor.delegatedScope?.countries || [];
    if (allowedCountries.length === 0) {
      return { items: [], meta: { page, limit, total: 0, totalPages: 1 } };
    }
    if (filters.countryCode) {
      assertFreelanceCountryScope(actor, filters.countryCode);
      query.countryCode = filters.countryCode.toUpperCase();
    } else {
      query.countryCode = { $in: allowedCountries };
    }
  } else if (filters.countryCode) {
    query.countryCode = filters.countryCode.toUpperCase();
  }

  if (filters.moderationStatus) {
    query.moderationStatus = filters.moderationStatus;
  }
  if (filters.isPublic !== undefined) {
    query.isPublic = filters.isPublic;
  }
  if (filters.q) {
    const escaped = String(filters.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    query.$or = [
      { displayName: { $regex: escaped, $options: 'i' } },
      { username: { $regex: escaped, $options: 'i' } },
      { headline: { $regex: escaped, $options: 'i' } }
    ];
  }

  const [items, total] = await Promise.all([
    FreelancerProfile.find(query)
      .populate('locationId', 'name slug levelKey countryCode')
      .populate('categoryIds', 'name slug')
      .populate('skillIds', 'name slug')
      .populate('userId', 'fullName email status countryCode')
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    FreelancerProfile.countDocuments(query)
  ]);

  return {
    items: items.map((doc) => ({
      ...doc,
      user: doc.userId && typeof doc.userId === 'object'
        ? {
            id: doc.userId._id?.toString(),
            fullName: doc.userId.fullName,
            email: doc.userId.email,
            status: doc.userId.status,
            countryCode: doc.userId.countryCode ?? null
          }
        : null,
      userId: doc.userId?._id?.toString() ?? doc.userId?.toString()
    })),
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
  };
}

/**
 * Applies Owner or authorized Admin moderation action (APPROVE, REJECT, HIDE, RESTORE).
 *
 * @param {string} profileId
 * @param {{ action: 'APPROVE' | 'REJECT' | 'HIDE' | 'RESTORE', note?: string, version?: number }} input
 * @param {{ id: string, roleCode: string, delegatedScope?: { countries?: string[] } }} actor
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} [context]
 */
export async function moderateFreelancerProfile(profileId, input, actor, context = {}) {
  const profile = await FreelancerProfile.findOne({ _id: profileId, isDeleted: false });
  if (!profile) {
    throw new AppError('Freelancer profile not found', 404, 'PROFILE_NOT_FOUND');
  }

  assertFreelanceCountryScope(actor, profile.countryCode);

  if (input.version !== undefined && profile.__v !== input.version) {
    throw new AppError('Profile was modified concurrently. Please refresh.', 409, 'CONFLICT_VERSION');
  }

  const now = new Date();
  const before = {
    moderationStatus: profile.moderationStatus,
    rejectionReason: profile.rejectionReason,
    isPublic: profile.isPublic
  };

  if (input.action === 'APPROVE') {
    if (!profile.isComplete) {
      throw new AppError(
        'Cannot approve an incomplete freelancer profile',
        400,
        'PROFILE_INCOMPLETE'
      );
    }
    profile.moderationStatus = 'APPROVED';
    profile.rejectionReason = null;
    profile.moderationNote = input.note || 'Approved';
  } else if (input.action === 'REJECT') {
    profile.moderationStatus = 'REJECTED';
    profile.rejectionReason = input.note;
    profile.moderationNote = input.note;
  } else if (input.action === 'HIDE') {
    profile.moderationStatus = 'HIDDEN';
    profile.moderationNote = input.note || 'Hidden by moderator';
  } else if (input.action === 'RESTORE') {
    profile.moderationStatus = profile.isComplete ? 'APPROVED' : 'PENDING_REVIEW';
    profile.rejectionReason = null;
    profile.moderationNote = input.note || 'Restored by moderator';
  }

  profile.moderatedBy = actor.id;
  profile.moderatedAt = now;
  await profile.save();

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: `FREELANCER_PROFILE_MODERATE_${input.action}`,
    resourceType: 'FreelancerProfile',
    resourceId: profile._id.toString(),
    beforeSnapshot: before,
    afterSnapshot: {
      moderationStatus: profile.moderationStatus,
      rejectionReason: profile.rejectionReason,
      isPublic: profile.isPublic
    },
    metadata: {
      portal: 'FREELANCE',
      countryCode: profile.countryCode,
      username: profile.username
    },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return profile.toObject();
}

/**
 * Soft-deletes a Freelancer profile by Owner or authorized Admin (`freelance:delete`).
 *
 * @param {string} profileId
 * @param {{ id: string, roleCode: string, delegatedScope?: { countries?: string[] } }} actor
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} [context]
 */
export async function softDeleteFreelancerProfile(profileId, actor, context = {}) {
  const profile = await FreelancerProfile.findOne({ _id: profileId, isDeleted: false });
  if (!profile) {
    throw new AppError('Freelancer profile not found', 404, 'PROFILE_NOT_FOUND');
  }

  assertFreelanceCountryScope(actor, profile.countryCode);

  const before = {
    isDeleted: profile.isDeleted,
    isPublic: profile.isPublic,
    moderationStatus: profile.moderationStatus
  };

  profile.isDeleted = true;
  profile.deletedAt = new Date();
  profile.isPublic = false;
  profile.moderatedBy = actor.id;
  profile.moderatedAt = new Date();
  await profile.save();

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'FREELANCER_PROFILE_DELETED',
    resourceType: 'FreelancerProfile',
    resourceId: profile._id.toString(),
    beforeSnapshot: before,
    afterSnapshot: {
      isDeleted: profile.isDeleted,
      isPublic: profile.isPublic
    },
    metadata: {
      portal: 'FREELANCE',
      countryCode: profile.countryCode,
      username: profile.username
    },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return { deleted: true, id: profile._id.toString() };
}

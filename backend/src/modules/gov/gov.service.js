import { GovernmentPost, GOV_VERIFICATION_STATUSES } from '../../models/governmentPost.model.js';
import { Location } from '../../models/location.model.js';
import { AppError } from '../../utils/appError.js';
import { slugify } from '../../utils/slugify.js';
import { createAuditLog } from '../audit/audit.service.js';
import { notifyMatchingSubscribers } from '../alerts/alertMatcher.service.js';
import { assertPortalPublishingAllowed } from '../portals/portals.service.js';
import { ROLES } from '../rbac/rbac.constants.js';

/**
 * Enforces country & GOV portal scope for delegated ADMINs.
 * OWNER bypasses scope checks.
 *
 * @param {{ roleCode: string, delegatedScope?: { portals?: string[], countries?: string[] } }} actor
 * @param {string} countryCode
 */
function assertGovCountryScope(actor, countryCode) {
  if (actor.roleCode === ROLES.OWNER) {
    return;
  }
  const portals = actor.delegatedScope?.portals || [];
  const countries = actor.delegatedScope?.countries || [];
  if (!portals.includes('GOV') || !countries.includes(countryCode.toUpperCase())) {
    throw new AppError(
      `Access denied outside delegated GOV scope for country ${countryCode}`,
      403,
      'FORBIDDEN'
    );
  }
}

/**
 * Lists published, non-expired Government Portal listings for public visitors.
 * Supports country, postType, location subtree filtering, search, deadline sorting, and pagination.
 *
 * @param {{
 *   countryCode?: string,
 *   postType?: string,
 *   locationId?: string,
 *   q?: string,
 *   sort?: 'latest' | 'deadline',
 *   page?: number,
 *   limit?: number
 * }} filters
 */
export async function listPublicGovPosts(filters = {}) {
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(filters.limit) || 12));
  const skip = (page - 1) * limit;
  const now = new Date();

  const query = {
    isDeleted: false,
    verificationStatus: 'PUBLISHED',
    $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }]
  };

  if (filters.countryCode) {
    query.countryCode = filters.countryCode.toUpperCase();
  }
  if (filters.postType) {
    query.postType = filters.postType.toUpperCase();
  }
  if (filters.locationId) {
    const childLocations = await Location.find({
      $or: [{ _id: filters.locationId }, { ancestorIds: filters.locationId }],
      isDeleted: false
    })
      .select('_id')
      .lean();
    query.locationIds = { $in: childLocations.map((l) => l._id) };
  }
  if (filters.q) {
    const escaped = filters.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    query.$and = [
      {
        $or: [
          { title: { $regex: escaped, $options: 'i' } },
          { departmentName: { $regex: escaped, $options: 'i' } },
          { qualification: { $regex: escaped, $options: 'i' } }
        ]
      }
    ];
  }

  const sortSpec =
    filters.sort === 'deadline'
      ? { lastDate: 1, publishedAt: -1 }
      : { publishedAt: -1, createdAt: -1 };

  const [items, total] = await Promise.all([
    GovernmentPost.find(query)
      .populate('locationIds', 'name slug levelKey levelDepth countryCode')
      .sort(sortSpec)
      .skip(skip)
      .limit(limit)
      .lean(),
    GovernmentPost.countDocuments(query)
  ]);

  return {
    items,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit))
    }
  };
}

/**
 * Retrieves a single published Government Portal listing by countryCode, postType, and slug.
 *
 * @param {string} countryCode
 * @param {string} postType
 * @param {string} slug
 */
export async function getPublicGovPostDetail(countryCode, postType, slug) {
  const now = new Date();
  const post = await GovernmentPost.findOne({
    countryCode: countryCode.toUpperCase(),
    postType: postType.toUpperCase(),
    slug: slug.toLowerCase(),
    isDeleted: false,
    verificationStatus: 'PUBLISHED',
    $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }]
  })
    .populate('locationIds', 'name slug levelKey levelDepth countryCode')
    .populate('verifiedBy', 'fullName roleCode')
    .lean();

  if (!post) {
    throw new AppError('Government listing not found', 404, 'GOV_POST_NOT_FOUND');
  }

  return post;
}

/**
 * Lists Government Portal listings for Owner/Admin management with status counts.
 * Enforces country scope for delegated Admins.
 *
 * @param {{
 *   countryCode?: string,
 *   postType?: string,
 *   verificationStatus?: string,
 *   q?: string,
 *   page?: number,
 *   limit?: number
 * }} filters
 * @param {{ roleCode: string, delegatedScope?: { countries?: string[] } }} actor
 */
export async function listAdminGovPosts(filters = {}, actor) {
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const skip = (page - 1) * limit;

  const baseMatch = { isDeleted: false };

  if (actor.roleCode === ROLES.ADMIN) {
    const allowedCountries = actor.delegatedScope?.countries || [];
    if (filters.countryCode) {
      assertGovCountryScope(actor, filters.countryCode);
      baseMatch.countryCode = filters.countryCode.toUpperCase();
    } else {
      baseMatch.countryCode = { $in: allowedCountries };
    }
  } else if (filters.countryCode) {
    baseMatch.countryCode = filters.countryCode.toUpperCase();
  }

  if (filters.postType) {
    baseMatch.postType = filters.postType.toUpperCase();
  }

  const listQuery = { ...baseMatch };
  if (filters.verificationStatus) {
    listQuery.verificationStatus = filters.verificationStatus;
  }
  if (filters.q) {
    const escaped = filters.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    listQuery.$or = [
      { title: { $regex: escaped, $options: 'i' } },
      { departmentName: { $regex: escaped, $options: 'i' } }
    ];
  }

  const [items, total, countsAgg] = await Promise.all([
    GovernmentPost.find(listQuery)
      .populate('locationIds', 'name levelKey countryCode')
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    GovernmentPost.countDocuments(listQuery),
    GovernmentPost.aggregate([
      { $match: baseMatch },
      { $group: { _id: '$verificationStatus', count: { $sum: 1 } } }
    ])
  ]);

  const statusCounts = Object.fromEntries(GOV_VERIFICATION_STATUSES.map((s) => [s, 0]));
  for (const row of countsAgg) {
    statusCounts[row._id] = row.count;
  }

  return {
    items,
    statusCounts,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit))
    }
  };
}

/**
 * Creates a Government Portal listing in DRAFT or PENDING_VERIFICATION status.
 * Never auto-verifies or auto-publishes.
 *
 * @param {Record<string, any>} input
 * @param {{ id: string, roleCode: string, delegatedScope?: { portals?: string[], countries?: string[] } }} actor
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} context
 */
export async function createGovPost(input, actor, context = {}) {
  assertGovCountryScope(actor, input.countryCode);

  const baseSlug = slugify(input.title);
  if (!baseSlug) {
    throw new AppError('Title must contain alphanumeric characters', 400, 'INVALID_TITLE');
  }

  if (input.locationIds?.length) {
    const validLocs = await Location.countDocuments({
      _id: { $in: input.locationIds },
      countryCode: input.countryCode.toUpperCase(),
      isDeleted: false
    });
    if (validLocs !== input.locationIds.length) {
      throw new AppError(
        'One or more locationIds do not belong to the selected country',
        400,
        'INVALID_LOCATIONS'
      );
    }
  }

  const initialStatus = input.submitForVerification ? 'PENDING_VERIFICATION' : 'DRAFT';

  try {
    const created = await GovernmentPost.create({
      ...input,
      slug: baseSlug,
      countryCode: input.countryCode.toUpperCase(),
      verificationStatus: initialStatus,
      verifiedAt: null,
      verifiedBy: null,
      publishedAt: null,
      createdBy: actor.id,
      updatedBy: actor.id,
      verificationHistory: [
        {
          status: initialStatus,
          actorId: actor.id,
          actorRole: actor.roleCode,
          note: 'Initial creation'
        }
      ]
    });

    await createAuditLog({
      actorId: actor.id,
      actorRole: actor.roleCode,
      action: 'GOV_POST_CREATED',
      resourceType: 'GovernmentPost',
      resourceId: created._id.toString(),
      afterSnapshot: {
        postType: created.postType,
        countryCode: created.countryCode,
        verificationStatus: created.verificationStatus,
        sourceUrl: created.sourceUrl
      },
      ipAddress: context.ipAddress ?? null,
      userAgent: context.userAgent ?? null
    });

    return created.toObject();
  } catch (err) {
    if (err?.code === 11000) {
      throw new AppError(
        'A listing with this title/slug already exists for this country and type',
        409,
        'GOV_POST_EXISTS'
      );
    }
    throw err;
  }
}

/**
 * Updates a Government Portal listing with OCC check and country-scope enforcement.
 * If sourceUrl or sourceOrganization changes on a VERIFIED/PUBLISHED post, resets status to PENDING_VERIFICATION.
 *
 * @param {string} id
 * @param {Record<string, any>} input
 * @param {{ id: string, roleCode: string, delegatedScope?: { portals?: string[], countries?: string[] } }} actor
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} context
 */
export async function updateGovPost(id, input, actor, context = {}) {
  const post = await GovernmentPost.findOne({ _id: id, isDeleted: false });
  if (!post) {
    throw new AppError('Government listing not found', 404, 'GOV_POST_NOT_FOUND');
  }

  assertGovCountryScope(actor, post.countryCode);

  if (typeof input.version === 'number' && post.__v !== input.version) {
    throw new AppError('Listing was modified concurrently', 409, 'CONFLICT');
  }

  const sourceChanged =
    (input.sourceUrl !== undefined && input.sourceUrl !== post.sourceUrl) ||
    (input.sourceOrganization !== undefined &&
      input.sourceOrganization !== post.sourceOrganization);

  const updatableFields = [
    'title',
    'departmentName',
    'isNational',
    'locationIds',
    'vacancyCount',
    'qualification',
    'eligibilityCriteria',
    'ageLimit',
    'salaryPayScale',
    'applicationFee',
    'applicationStartDate',
    'lastDate',
    'examDate',
    'notificationDate',
    'officialNotificationUrl',
    'officialApplicationUrl',
    'sourceOrganization',
    'sourceUrl',
    'expiresAt'
  ];

  for (const field of updatableFields) {
    if (input[field] !== undefined) {
      post[field] = input[field];
    }
  }
  if (input.title !== undefined) {
    post.slug = slugify(input.title);
  }
  post.updatedBy = actor.id;

  if (sourceChanged && ['VERIFIED', 'PUBLISHED'].includes(post.verificationStatus)) {
    post.verificationStatus = 'PENDING_VERIFICATION';
    post.verifiedAt = null;
    post.verifiedBy = null;
    post.publishedAt = null;
    post.verificationHistory.push({
      status: 'PENDING_VERIFICATION',
      actorId: actor.id,
      actorRole: actor.roleCode,
      note: 'Source updated; re-verification required'
    });
  }

  await post.save();

  if (post.verificationStatus === 'PUBLISHED') {
    void notifyMatchingSubscribers({
      portalCode: 'GOV',
      targetType: 'GOV_POST',
      targetId: post._id,
      title: post.title,
      countryCode: post.countryCode,
      postType: post.postType,
      locationId: post.locationId ?? null,
      actionRoute: `/gov/${String(post.countryCode).toLowerCase()}/jobs/${post.slug}`
    }).catch(() => {});
  }

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'GOV_POST_UPDATED',
    resourceType: 'GovernmentPost',
    resourceId: post._id.toString(),
    afterSnapshot: { verificationStatus: post.verificationStatus, sourceChanged },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return post.toObject();
}

/**
 * Transitions a Government Portal listing through the official source verification workflow.
 * - SUBMIT: DRAFT / REJECTED -> PENDING_VERIFICATION
 * - VERIFY: PENDING_VERIFICATION -> VERIFIED (requires sourceUrl; records verifiedBy & verifiedAt)
 * - REJECT: PENDING_VERIFICATION / VERIFIED -> REJECTED
 * - PUBLISH: VERIFIED -> PUBLISHED (OWNER ONLY; rejects expired listings)
 * - ARCHIVE: any -> ARCHIVED
 *
 * @param {string} id
 * @param {{ action: 'SUBMIT' | 'VERIFY' | 'REJECT' | 'PUBLISH' | 'ARCHIVE', note?: string }} input
 * @param {{ id: string, roleCode: string, delegatedScope?: { portals?: string[], countries?: string[] } }} actor
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} context
 */
export async function transitionGovPostStatus(id, input, actor, context = {}) {
  const post = await GovernmentPost.findOne({ _id: id, isDeleted: false });
  if (!post) {
    throw new AppError('Government listing not found', 404, 'GOV_POST_NOT_FOUND');
  }

  assertGovCountryScope(actor, post.countryCode);

  const now = new Date();
  const beforeStatus = post.verificationStatus;

  if (input.action === 'SUBMIT') {
    if (!['DRAFT', 'REJECTED'].includes(post.verificationStatus)) {
      throw new AppError('Only DRAFT or REJECTED posts can be submitted', 400, 'INVALID_TRANSITION');
    }
    post.verificationStatus = 'PENDING_VERIFICATION';
    post.rejectionReason = null;
  } else if (input.action === 'VERIFY') {
    if (post.verificationStatus !== 'PENDING_VERIFICATION') {
      throw new AppError('Only PENDING_VERIFICATION posts can be verified', 400, 'INVALID_TRANSITION');
    }
    if (!post.sourceUrl) {
      throw new AppError('Official source URL is required for verification', 400, 'SOURCE_URL_REQUIRED');
    }
    post.verificationStatus = 'VERIFIED';
    post.verifiedAt = now;
    post.verifiedBy = actor.id;
    post.rejectionReason = null;
  } else if (input.action === 'REJECT') {
    if (!['PENDING_VERIFICATION', 'VERIFIED'].includes(post.verificationStatus)) {
      throw new AppError('Only pending or verified posts can be rejected', 400, 'INVALID_TRANSITION');
    }
    post.verificationStatus = 'REJECTED';
    post.rejectionReason = input.note || 'Source verification failed';
    post.publishedAt = null;
  } else if (input.action === 'PUBLISH') {
    if (actor.roleCode !== ROLES.OWNER) {
      throw new AppError('Only Owner has final publishing authority', 403, 'OWNER_PUBLISH_ONLY');
    }
    await assertPortalPublishingAllowed('GOV');
    if (post.verificationStatus !== 'VERIFIED') {
      throw new AppError('Only VERIFIED posts can be published', 400, 'MUST_BE_VERIFIED');
    }
    if (post.expiresAt && post.expiresAt <= now) {
      throw new AppError('Cannot publish an already expired listing', 400, 'CANNOT_PUBLISH_EXPIRED');
    }
    post.verificationStatus = 'PUBLISHED';
    post.publishedAt = now;
  } else if (input.action === 'UNPUBLISH') {
    if (actor.roleCode !== ROLES.OWNER) {
      throw new AppError('Only Owner can unpublish a government listing', 403, 'OWNER_PUBLISH_ONLY');
    }
    if (post.verificationStatus !== 'PUBLISHED') {
      throw new AppError('Only PUBLISHED posts can be unpublished', 400, 'INVALID_TRANSITION');
    }
    post.verificationStatus = 'VERIFIED';
    post.publishedAt = null;
  } else if (input.action === 'ARCHIVE') {
    post.verificationStatus = 'ARCHIVED';
  }

  post.updatedBy = actor.id;
  post.verificationHistory.push({
    status: post.verificationStatus,
    actorId: actor.id,
    actorRole: actor.roleCode,
    note: input.note || input.action,
    at: now
  });

  await post.save();

  if (post.verificationStatus === 'PUBLISHED') {
    void notifyMatchingSubscribers({
      portalCode: 'GOV',
      targetType: 'GOV_POST',
      targetId: post._id,
      title: post.title,
      countryCode: post.countryCode,
      postType: post.postType,
      locationId: post.locationId ?? null,
      actionRoute: `/gov/${String(post.countryCode).toLowerCase()}/jobs/${post.slug}`
    }).catch(() => {});
  }

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: `GOV_POST_${input.action}`,
    resourceType: 'GovernmentPost',
    resourceId: post._id.toString(),
    beforeSnapshot: { verificationStatus: beforeStatus },
    afterSnapshot: { verificationStatus: post.verificationStatus },
    metadata: { countryCode: post.countryCode, postType: post.postType },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return post.toObject();
}

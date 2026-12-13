/**
 * @fileoverview Service layer for user-specific Saved Jobs and Saved Government Posts.
 * Enforces user ownership, database-level duplicate safety, and portal availability rules.
 */

import { BlogPost } from '../../models/blogPost.model.js';
import { FreelanceProject } from '../../models/freelanceProject.model.js';
import { GovernmentPost } from '../../models/governmentPost.model.js';
import { Job } from '../../models/job.model.js';
import { SavedItem } from '../../models/savedItem.model.js';
import { AppError } from '../../utils/appError.js';
import { createAuditLog } from '../audit/audit.service.js';
import { getPortalAvailability } from '../portals/portals.service.js';

/**
 * Resolves the portal code and Mongoose model name for a saved item type.
 *
 * @param {'JOB' | 'GOV_POST'} itemType - Saved item type.
 * @returns {{ portalCode: 'PRIVATE' | 'GOV', itemModel: 'Job' | 'GovernmentPost' }}
 */
function resolveItemMetadata(itemType) {
  if (itemType === 'JOB') {
    return { portalCode: 'PRIVATE', itemModel: 'Job' };
  }
  if (itemType === 'FREELANCE_PROJECT') {
    return { portalCode: 'FREELANCE', itemModel: 'FreelanceProject' };
  }
  if (itemType === 'BLOG_POST') {
    return { portalCode: 'BLOG', itemModel: 'BlogPost' };
  }
  return { portalCode: 'GOV', itemModel: 'GovernmentPost' };
}

/**
 * Verifies that a target portal is currently enabled, throwing 503 PORTAL_DISABLED otherwise.
 *
 * @param {'PRIVATE' | 'GOV'} portalCode - Portal code to check.
 * @returns {Promise<void>}
 * @throws {AppError} 503 PORTAL_DISABLED when the portal is disabled.
 */
async function assertTargetPortalEnabled(portalCode) {
  const status = await getPortalAvailability(portalCode);
  if (!status.enabled) {
    throw new AppError(
      status.maintenanceMessage || `${status.name} is currently unavailable.`,
      503,
      'PORTAL_DISABLED'
    );
  }
}

/**
 * Verifies that the target listing exists, is published, and is not soft-deleted or expired.
 *
 * @param {'JOB' | 'GOV_POST'} itemType - Saved item type.
 * @param {string} itemId - Target listing ObjectId.
 * @returns {Promise<Record<string, unknown>>}
 * @throws {AppError} 404 LISTING_NOT_FOUND when listing is unavailable.
 */
async function assertPublishedListingExists(itemType, itemId) {
  const now = new Date();
  if (itemType === 'JOB') {
    const job = await Job.findOne({
      _id: itemId,
      publicationStatus: 'PUBLISHED',
      isDeleted: false,
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }]
    }).lean();

    if (!job) {
      throw new AppError('Published private job not found', 404, 'LISTING_NOT_FOUND');
    }
    return job;
  }

  if (itemType === 'FREELANCE_PROJECT') {
    const project = await FreelanceProject.findOne({
      _id: itemId,
      moderationStatus: 'APPROVED',
      isDeleted: false
    }).lean();

    if (!project) {
      throw new AppError('Published freelance project not found', 404, 'LISTING_NOT_FOUND');
    }
    return project;
  }

  if (itemType === 'BLOG_POST') {
    const post = await BlogPost.findOne({
      _id: itemId,
      status: 'PUBLISHED',
      isDeleted: false
    }).lean();

    if (!post) {
      throw new AppError('Published blog article not found', 404, 'LISTING_NOT_FOUND');
    }
    return post;
  }

  const govPost = await GovernmentPost.findOne({
    _id: itemId,
    verificationStatus: 'PUBLISHED',
    isDeleted: false,
    $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }]
  }).lean();

  if (!govPost) {
    throw new AppError('Published government post not found', 404, 'LISTING_NOT_FOUND');
  }
  return govPost;
}

/**
 * Saves a published Private Job or Government Post for the authenticated user.
 * Handles concurrent duplicate requests safely via unique index + upsert.
 *
 * @param {{ id: string, roleCode: string }} actor - Authenticated user.
 * @param {{ itemType: 'JOB' | 'GOV_POST', itemId: string }} input - Save payload.
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} [context] - Request context.
 * @returns {Promise<{ savedItem: Record<string, unknown>, alreadySaved: boolean }>}
 * @throws {AppError} 503 PORTAL_DISABLED or 404 LISTING_NOT_FOUND.
 */
export async function saveItemForUser(actor, input, context = {}) {
  const { portalCode, itemModel } = resolveItemMetadata(input.itemType);
  await assertTargetPortalEnabled(portalCode);
  await assertPublishedListingExists(input.itemType, input.itemId);

  const existingActive = await SavedItem.findOne({
    userId: actor.id,
    itemType: input.itemType,
    itemId: input.itemId,
    isDeleted: false
  }).lean();

  if (existingActive) {
    return { savedItem: existingActive, alreadySaved: true };
  }

  const now = new Date();
  let savedItem;
  let alreadySaved = false;

  try {
    savedItem = await SavedItem.findOneAndUpdate(
      { userId: actor.id, itemType: input.itemType, itemId: input.itemId },
      {
        $set: {
          itemModel,
          portalCode,
          savedAt: now,
          isDeleted: false,
          deletedAt: null
        }
      },
      { upsert: true, new: true }
    ).lean();
  } catch (err) {
    if (err?.code === 11000) {
      savedItem = await SavedItem.findOne({
        userId: actor.id,
        itemType: input.itemType,
        itemId: input.itemId,
        isDeleted: false
      }).lean();
      alreadySaved = true;
    } else {
      throw err;
    }
  }

  if (!alreadySaved && savedItem) {
    await createAuditLog({
      actorId: actor.id,
      actorRole: actor.roleCode,
      action: 'SAVED_ITEM_CREATED',
      resourceType: 'SavedItem',
      resourceId: savedItem._id.toString(),
      metadata: { itemType: input.itemType, itemId: input.itemId, portalCode },
      ipAddress: context.ipAddress ?? null,
      userAgent: context.userAgent ?? null
    });
  }

  return { savedItem, alreadySaved };
}

/**
 * Lists the authenticated user's saved items with pagination and optional type filtering.
 * Respects portal availability: disabled portals are never exposed, while DB records remain preserved.
 *
 * @param {string} userId - Authenticated user ID.
 * @param {{ itemType?: 'JOB' | 'GOV_POST', page?: number, limit?: number }} [filters] - Query filters.
 * @returns {Promise<{ items: Array<Record<string, unknown>>, meta: Record<string, number>, disabledPortals: string[] }>}
 * @throws {AppError} 503 PORTAL_DISABLED if filtering specifically for a disabled portal.
 */
export async function listSavedItemsForUser(userId, filters = {}) {
  const [privatePortal, govPortal, freelancePortal, blogPortal] = await Promise.all([
    getPortalAvailability('PRIVATE'),
    getPortalAvailability('GOV'),
    getPortalAvailability('FREELANCE'),
    getPortalAvailability('BLOG')
  ]);

  const disabledPortals = [];
  if (!privatePortal.enabled) disabledPortals.push('PRIVATE');
  if (!govPortal.enabled) disabledPortals.push('GOV');
  if (!freelancePortal.enabled) disabledPortals.push('FREELANCE');
  if (!blogPortal.enabled) disabledPortals.push('BLOG');

  if (filters.itemType === 'JOB' && !privatePortal.enabled) {
    throw new AppError(
      privatePortal.maintenanceMessage || 'Global Private Jobs is currently unavailable.',
      503,
      'PORTAL_DISABLED'
    );
  }

  if (filters.itemType === 'GOV_POST' && !govPortal.enabled) {
    throw new AppError(
      govPortal.maintenanceMessage || 'Government Jobs & Information is currently unavailable.',
      503,
      'PORTAL_DISABLED'
    );
  }

  if (filters.itemType === 'FREELANCE_PROJECT' && !freelancePortal.enabled) {
    throw new AppError(
      freelancePortal.maintenanceMessage || 'Freelancing Marketplace is currently unavailable.',
      503,
      'PORTAL_DISABLED'
    );
  }

  if (filters.itemType === 'BLOG_POST' && !blogPortal.enabled) {
    throw new AppError(
      blogPortal.maintenanceMessage || 'Career Blog is currently unavailable.',
      503,
      'PORTAL_DISABLED'
    );
  }

  const allowedTypes = [];
  if (filters.itemType) {
    allowedTypes.push(filters.itemType);
  } else {
    if (privatePortal.enabled) allowedTypes.push('JOB');
    if (govPortal.enabled) allowedTypes.push('GOV_POST');
    if (freelancePortal.enabled) allowedTypes.push('FREELANCE_PROJECT');
    if (blogPortal.enabled) allowedTypes.push('BLOG_POST');
  }

  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(filters.limit) || 20));
  const skip = (page - 1) * limit;

  if (allowedTypes.length === 0) {
    return {
      items: [],
      meta: { page, limit, total: 0, totalPages: 1 },
      disabledPortals
    };
  }

  const query = {
    userId,
    isDeleted: false,
    itemType: { $in: allowedTypes }
  };

  const [rawItems, total] = await Promise.all([
    SavedItem.find(query)
      .populate({
        path: 'itemId',
        select:
          'title slug companyName departmentName postType countryCode workMode employmentType verificationStatus publicationStatus moderationStatus projectStatus pricingType budgetMin budgetMax currency status officialNotificationUrl officialApplicationUrl applyMode externalApplyUrl publishedAt expiresAt isDeleted'
      })
      .sort({ savedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    SavedItem.countDocuments(query)
  ]);

  const items = rawItems
    .filter((entry) => {
      if (!entry.itemId || entry.itemId.isDeleted) return false;
      if (entry.itemType === 'JOB') {
        return entry.itemId.publicationStatus === 'PUBLISHED';
      }
      if (entry.itemType === 'FREELANCE_PROJECT') {
        return entry.itemId.moderationStatus === 'APPROVED';
      }
      if (entry.itemType === 'BLOG_POST') {
        return entry.itemId.status === 'PUBLISHED';
      }
      return entry.itemId.verificationStatus === 'PUBLISHED';
    })
    .map((entry) => ({
      _id: entry._id,
      itemType: entry.itemType,
      portalCode: entry.portalCode,
      savedAt: entry.savedAt,
      listing: entry.itemId
    }));

  return {
    items,
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    disabledPortals
  };
}

/**
 * Lists the IDs of all saved items for the authenticated user across currently enabled portals.
 *
 * @param {string} userId - Authenticated user ID.
 * @returns {Promise<{ jobIds: string[], govPostIds: string[] }>}
 */
export async function listSavedItemIdsForUser(userId) {
  const [privatePortal, govPortal, freelancePortal, blogPortal] = await Promise.all([
    getPortalAvailability('PRIVATE'),
    getPortalAvailability('GOV'),
    getPortalAvailability('FREELANCE'),
    getPortalAvailability('BLOG')
  ]);

  const allowedTypes = [];
  if (privatePortal.enabled) allowedTypes.push('JOB');
  if (govPortal.enabled) allowedTypes.push('GOV_POST');
  if (freelancePortal.enabled) allowedTypes.push('FREELANCE_PROJECT');
  if (blogPortal.enabled) allowedTypes.push('BLOG_POST');

  if (allowedTypes.length === 0) {
    return { jobIds: [], govPostIds: [], freelanceProjectIds: [], blogPostIds: [] };
  }

  const rows = await SavedItem.find({
    userId,
    isDeleted: false,
    itemType: { $in: allowedTypes }
  })
    .select('itemType itemId')
    .lean();

  const jobIds = [];
  const govPostIds = [];
  const freelanceProjectIds = [];
  const blogPostIds = [];

  for (const row of rows) {
    const idStr = row.itemId.toString();
    if (row.itemType === 'JOB') {
      jobIds.push(idStr);
    } else if (row.itemType === 'GOV_POST') {
      govPostIds.push(idStr);
    } else if (row.itemType === 'FREELANCE_PROJECT') {
      freelanceProjectIds.push(idStr);
    } else if (row.itemType === 'BLOG_POST') {
      blogPostIds.push(idStr);
    }
  }

  return { jobIds, govPostIds, freelanceProjectIds, blogPostIds };
}

/**
 * Soft-deletes a saved item by its SavedItem ID, enforcing strict user ownership.
 *
 * @param {{ id: string, roleCode: string }} actor - Authenticated user.
 * @param {string} savedItemId - SavedItem document ID.
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} [context] - Request context.
 * @returns {Promise<{ removed: true, id: string }>}
 * @throws {AppError} 404 SAVED_ITEM_NOT_FOUND or 503 PORTAL_DISABLED.
 */
export async function removeSavedItemById(actor, savedItemId, context = {}) {
  const existing = await SavedItem.findOne({
    _id: savedItemId,
    userId: actor.id,
    isDeleted: false
  });

  if (!existing) {
    throw new AppError('Saved item not found', 404, 'SAVED_ITEM_NOT_FOUND');
  }

  await assertTargetPortalEnabled(existing.portalCode);

  existing.isDeleted = true;
  existing.deletedAt = new Date();
  await existing.save();

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'SAVED_ITEM_REMOVED',
    resourceType: 'SavedItem',
    resourceId: existing._id.toString(),
    metadata: {
      itemType: existing.itemType,
      itemId: existing.itemId.toString(),
      portalCode: existing.portalCode
    },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return { removed: true, id: existing._id.toString() };
}

/**
 * Soft-deletes a saved item by `(itemType, itemId)` for the authenticated user.
 *
 * @param {{ id: string, roleCode: string }} actor - Authenticated user.
 * @param {{ itemType: 'JOB' | 'GOV_POST', itemId: string }} target - Target listing identifier.
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} [context] - Request context.
 * @returns {Promise<{ removed: true, id: string }>}
 * @throws {AppError} 404 SAVED_ITEM_NOT_FOUND or 503 PORTAL_DISABLED.
 */
export async function removeSavedItemByTarget(actor, target, context = {}) {
  const { portalCode } = resolveItemMetadata(target.itemType);
  await assertTargetPortalEnabled(portalCode);

  const existing = await SavedItem.findOne({
    userId: actor.id,
    itemType: target.itemType,
    itemId: target.itemId,
    isDeleted: false
  });

  if (!existing) {
    throw new AppError('Saved item not found', 404, 'SAVED_ITEM_NOT_FOUND');
  }

  existing.isDeleted = true;
  existing.deletedAt = new Date();
  await existing.save();

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'SAVED_ITEM_REMOVED',
    resourceType: 'SavedItem',
    resourceId: existing._id.toString(),
    metadata: {
      itemType: existing.itemType,
      itemId: existing.itemId.toString(),
      portalCode: existing.portalCode
    },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return { removed: true, id: existing._id.toString() };
}

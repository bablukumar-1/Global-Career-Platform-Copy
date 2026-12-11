/**
 * @fileoverview Unified Global Search service across published Government Posts and Private Jobs.
 * Respects portal availability, verification, publication, expiry, and soft-delete rules.
 */

import { GovernmentPost } from '../../models/governmentPost.model.js';
import { Job } from '../../models/job.model.js';
import { Location } from '../../models/location.model.js';
import { AppError } from '../../utils/appError.js';
import { getAllPortalConfigs } from '../portals/portals.service.js';

const GOV_SEGMENT_MAP = Object.freeze({
  JOB: 'jobs',
  RESULT: 'results',
  ADMIT_CARD: 'admit-cards',
  ANSWER_KEY: 'answer-keys',
  SCHOLARSHIP: 'scholarships',
  ADMISSION: 'admissions',
  EXAM_CALENDAR: 'exam-calendars',
  NOTIFICATION: 'notifications'
});

const GOV_LABEL_MAP = Object.freeze({
  JOB: 'Government Jobs',
  RESULT: 'Results',
  ADMIT_CARD: 'Admit Cards',
  ANSWER_KEY: 'Answer Keys',
  SCHOLARSHIP: 'Scholarships',
  ADMISSION: 'Admissions',
  EXAM_CALENDAR: 'Exam Calendar',
  NOTIFICATION: 'Notifications'
});

/**
 * Escapes special regex characters in user search input.
 *
 * @param {string} value - Raw keyword string.
 * @returns {string}
 */
function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Resolves a location ID and all of its descendants for subtree filtering.
 *
 * @param {string} locationId - Root location ObjectId.
 * @returns {Promise<import('mongoose').Types.ObjectId[]>}
 */
async function resolveLocationSubtreeIds(locationId) {
  const nodes = await Location.find({
    isDeleted: false,
    $or: [{ _id: locationId }, { ancestorIds: locationId }]
  })
    .select('_id')
    .lean();

  return nodes.map((n) => n._id);
}

/**
 * Searches published Government Posts and Private Jobs using existing indexes and filters.
 *
 * @param {{
 *   q?: string,
 *   portal?: 'GOV' | 'PRIVATE',
 *   countryCode?: string,
 *   locationId?: string,
 *   categoryId?: string,
 *   postType?: string,
 *   employmentType?: string,
 *   workMode?: string,
 *   page?: number,
 *   limit?: number
 * }} filters - Search query parameters.
 * @returns {Promise<{
 *   items: Array<Record<string, unknown>>,
 *   meta: { page: number, limit: number, total: number, totalPages: number },
 *   disabledPortals: string[]
 * }>}
 * @throws {AppError} 503 PORTAL_DISABLED when filtering specifically for a disabled portal.
 */
export async function searchPlatformListings(filters = {}) {
  const { portals } = await getAllPortalConfigs();
  const govEnabled = Boolean(portals.GOV?.enabled);
  const privateEnabled = Boolean(portals.PRIVATE?.enabled);

  const disabledPortals = [];
  if (!govEnabled) disabledPortals.push('GOV');
  if (!privateEnabled) disabledPortals.push('PRIVATE');

  if (filters.portal === 'GOV' && !govEnabled) {
    throw new AppError(
      portals.GOV?.maintenanceMessage || 'Government Jobs & Information is currently unavailable.',
      503,
      'PORTAL_DISABLED'
    );
  }

  if (filters.portal === 'PRIVATE' && !privateEnabled) {
    throw new AppError(
      portals.PRIVATE?.maintenanceMessage || 'Global Private Jobs is currently unavailable.',
      503,
      'PORTAL_DISABLED'
    );
  }

  // Private-only filters exclude GOV unless user explicitly didn't restrict to GOV
  const hasPrivateOnlyFilter = Boolean(filters.categoryId || filters.employmentType || filters.workMode);
  const hasGovOnlyFilter = Boolean(filters.postType);

  const includeGov =
    govEnabled &&
    (!filters.portal || filters.portal === 'GOV') &&
    !hasPrivateOnlyFilter;

  const includePrivate =
    privateEnabled &&
    (!filters.portal || filters.portal === 'PRIVATE') &&
    !hasGovOnlyFilter;

  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(30, Math.max(1, Number(filters.limit) || 12));

  if (!includeGov && !includePrivate) {
    return {
      items: [],
      meta: { page, limit, total: 0, totalPages: 1 },
      disabledPortals
    };
  }

  const now = new Date();
  const locationSubtreeIds = filters.locationId
    ? await resolveLocationSubtreeIds(filters.locationId)
    : null;

  const keywordRegex = filters.q ? new RegExp(escapeRegex(filters.q), 'i') : null;

  // Build GOV query
  const govQuery = {
    isDeleted: false,
    verificationStatus: 'PUBLISHED',
    $and: [{ $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] }]
  };
  if (filters.countryCode) govQuery.countryCode = filters.countryCode;
  if (filters.postType) govQuery.postType = filters.postType;
  if (locationSubtreeIds) {
    if (locationSubtreeIds.length === 0) {
      govQuery._id = { $in: [] };
    } else {
      govQuery.locationIds = { $in: locationSubtreeIds };
    }
  }
  if (keywordRegex) {
    govQuery.$and.push({
      $or: [{ title: keywordRegex }, { departmentName: keywordRegex }, { qualification: keywordRegex }]
    });
  }

  // Build PRIVATE query
  const jobQuery = {
    isDeleted: false,
    publicationStatus: 'PUBLISHED',
    verificationStatus: 'VERIFIED',
    $and: [{ $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] }]
  };
  if (filters.countryCode) jobQuery.countryCode = filters.countryCode;
  if (filters.categoryId) jobQuery.categoryId = filters.categoryId;
  if (filters.employmentType) jobQuery.employmentType = filters.employmentType;
  if (filters.workMode) jobQuery.workMode = filters.workMode;
  if (locationSubtreeIds) {
    if (locationSubtreeIds.length === 0) {
      jobQuery._id = { $in: [] };
    } else {
      jobQuery.locationIds = { $in: locationSubtreeIds };
    }
  }
  if (keywordRegex) {
    jobQuery.$and.push({
      $or: [{ title: keywordRegex }, { companyName: keywordRegex }, { qualifications: keywordRegex }]
    });
  }

  const fetchLimit = page * limit;

  const [govPosts, govTotal, privateJobs, privateTotal] = await Promise.all([
    includeGov
      ? GovernmentPost.find(govQuery)
          .select(
            'title slug postType departmentName countryCode isNational locationIds qualification verifiedAt publishedAt lastDate'
          )
          .populate('locationIds', 'name levelKey')
          .sort({ publishedAt: -1, createdAt: -1 })
          .limit(fetchLimit)
          .lean()
      : Promise.resolve([]),
    includeGov ? GovernmentPost.countDocuments(govQuery) : Promise.resolve(0),
    includePrivate
      ? Job.find(jobQuery)
          .select(
            'title slug companyName countryCode workMode employmentType experienceMinYears experienceMaxYears salaryMin salaryMax salaryCurrency locationIds verificationStatus publishedAt'
          )
          .populate('locationIds', 'name levelKey')
          .sort({ publishedAt: -1, createdAt: -1 })
          .limit(fetchLimit)
          .lean()
      : Promise.resolve([]),
    includePrivate ? Job.countDocuments(jobQuery) : Promise.resolve(0)
  ]);

  const mappedGov = govPosts.map((post) => {
    const segment = GOV_SEGMENT_MAP[post.postType] || 'jobs';
    const label = GOV_LABEL_MAP[post.postType] || 'Government';
    const locationLabel = post.isNational
      ? 'National'
      : post.locationIds?.map((l) => l.name).join(', ') || post.countryCode;

    return {
      itemType: 'GOV_POST',
      itemId: post._id.toString(),
      portalCode: 'GOV',
      portalLabel: label,
      title: post.title,
      organization: post.departmentName,
      countryCode: post.countryCode,
      locationLabel,
      dateLabel: post.lastDate ? `Last Date: ${new Date(post.lastDate).toLocaleDateString()}` : null,
      verified: Boolean(post.verifiedAt),
      verifiedAt: post.verifiedAt || null,
      tags: post.qualification ? [post.qualification] : [],
      publishedAt: post.publishedAt,
      route: `/gov/${post.countryCode.toLowerCase()}/${segment}/${post.slug}`
    };
  });

  const mappedJobs = privateJobs.map((job) => {
    const locationLabel =
      job.workMode === 'REMOTE'
        ? `Remote (${job.countryCode})`
        : job.locationIds?.map((l) => l.name).join(', ') || job.countryCode;

    const tags = [
      job.employmentType.replace('_', ' '),
      job.workMode,
      `${job.experienceMinYears}${job.experienceMaxYears ? '-' + job.experienceMaxYears : '+'} yrs`
    ];
    if (job.salaryMin !== null && job.salaryMin !== undefined) {
      tags.push(
        `${job.salaryCurrency || ''} ${job.salaryMin}${job.salaryMax ? '-' + job.salaryMax : '+'}`.trim()
      );
    }

    return {
      itemType: 'JOB',
      itemId: job._id.toString(),
      portalCode: 'PRIVATE',
      portalLabel: 'Private Jobs',
      title: job.title,
      organization: job.companyName,
      countryCode: job.countryCode,
      locationLabel,
      dateLabel: job.publishedAt
        ? `Published ${new Date(job.publishedAt).toLocaleDateString()}`
        : null,
      verified: job.verificationStatus === 'VERIFIED',
      verifiedAt: null,
      tags,
      publishedAt: job.publishedAt,
      route: `/jobs/detail/${job.slug}`
    };
  });

  const combined = [...mappedGov, ...mappedJobs].sort((a, b) => {
    const tA = a.publishedAt ? new Date(a.publishedAt).getTime() : 0;
    const tB = b.publishedAt ? new Date(b.publishedAt).getTime() : 0;
    return tB - tA;
  });

  const skip = (page - 1) * limit;
  const total = govTotal + privateTotal;

  return {
    items: combined.slice(skip, skip + limit),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit))
    },
    disabledPortals
  };
}

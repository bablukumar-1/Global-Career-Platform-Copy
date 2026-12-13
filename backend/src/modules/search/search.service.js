/**
 * @fileoverview Unified Global Search service across published Government Posts and Private Jobs.
 * Respects portal availability, verification, publication, expiry, and soft-delete rules.
 */

import { BlogPost } from '../../models/blogPost.model.js';
import { FreelanceProject } from '../../models/freelanceProject.model.js';
import { FreelancerProfile } from '../../models/freelancerProfile.model.js';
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
  const freelanceEnabled = Boolean(portals.FREELANCE?.enabled);
  const blogEnabled = Boolean(portals.BLOG?.enabled);

  const disabledPortals = [];
  if (!govEnabled) disabledPortals.push('GOV');
  if (!privateEnabled) disabledPortals.push('PRIVATE');
  if (!freelanceEnabled) disabledPortals.push('FREELANCE');
  if (!blogEnabled) disabledPortals.push('BLOG');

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

  if (filters.portal === 'FREELANCE' && !freelanceEnabled) {
    throw new AppError(
      portals.FREELANCE?.maintenanceMessage || 'Freelancing Marketplace is currently unavailable.',
      503,
      'PORTAL_DISABLED'
    );
  }

  if (filters.portal === 'BLOG' && !blogEnabled) {
    throw new AppError(
      portals.BLOG?.maintenanceMessage || 'Career Blog is currently unavailable.',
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

  const includeFreelance =
    freelanceEnabled &&
    (!filters.portal || filters.portal === 'FREELANCE') &&
    !hasGovOnlyFilter &&
    !filters.employmentType;

  const includeBlog =
    blogEnabled &&
    (!filters.portal || filters.portal === 'BLOG') &&
    !hasGovOnlyFilter &&
    !filters.employmentType &&
    !filters.workMode &&
    !filters.locationId;

  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(30, Math.max(1, Number(filters.limit) || 12));

  if (!includeGov && !includePrivate && !includeFreelance && !includeBlog) {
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

  // Build FREELANCE queries (OD-15, OD-18, OD-39)
  const freelanceProjQuery = {
    isDeleted: false,
    moderationStatus: 'APPROVED',
    projectStatus: 'OPEN',
    $and: [{ $or: [{ deadlineAt: null }, { deadlineAt: { $gt: now } }] }]
  };
  if (filters.countryCode) freelanceProjQuery.countryCode = filters.countryCode;
  if (filters.categoryId) freelanceProjQuery.categoryId = filters.categoryId;
  if (filters.workMode) freelanceProjQuery.workMode = filters.workMode;
  if (locationSubtreeIds) {
    if (locationSubtreeIds.length === 0) {
      freelanceProjQuery._id = { $in: [] };
    } else {
      freelanceProjQuery.locationId = { $in: locationSubtreeIds };
    }
  }
  if (keywordRegex) {
    freelanceProjQuery.$and.push({
      $or: [{ title: keywordRegex }, { description: keywordRegex }, { requirements: keywordRegex }]
    });
  }

  const includeFreelancerProfiles = includeFreelance && !filters.workMode;
  const freelancerQuery = {
    isDeleted: false,
    moderationStatus: 'APPROVED',
    isPublic: true,
    isComplete: true
  };
  if (filters.countryCode) freelancerQuery.countryCode = filters.countryCode;
  if (filters.categoryId) freelancerQuery.categoryIds = filters.categoryId;
  if (locationSubtreeIds) {
    if (locationSubtreeIds.length === 0) {
      freelancerQuery._id = { $in: [] };
    } else {
      freelancerQuery.locationId = { $in: locationSubtreeIds };
    }
  }
  if (keywordRegex) {
    freelancerQuery.$or = [
      { displayName: keywordRegex },
      { headline: keywordRegex },
      { bio: keywordRegex },
      { username: keywordRegex }
    ];
  }

  const blogQuery = {
    isDeleted: false,
    status: 'PUBLISHED'
  };
  if (filters.countryCode) blogQuery.countryCode = filters.countryCode;
  if (filters.categoryId) blogQuery.categoryId = filters.categoryId;
  if (keywordRegex) {
    blogQuery.$or = [{ title: keywordRegex }, { excerpt: keywordRegex }, { tags: keywordRegex }];
  }

  const fetchLimit = page * limit;

  const [
    govPosts,
    govTotal,
    privateJobs,
    privateTotal,
    freelanceProjects,
    freelanceProjTotal,
    freelancerProfiles,
    freelancerTotal,
    blogPosts,
    blogTotal
  ] = await Promise.all([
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
    includePrivate ? Job.countDocuments(jobQuery) : Promise.resolve(0),
    includeFreelance
      ? FreelanceProject.find(freelanceProjQuery)
          .select(
            'title slug pricingType budgetMin budgetMax currency workMode countryCode locationId experienceLevel publishedAt createdAt deadlineAt'
          )
          .populate('locationId', 'name levelKey')
          .sort({ publishedAt: -1, createdAt: -1 })
          .limit(fetchLimit)
          .lean()
      : Promise.resolve([]),
    includeFreelance ? FreelanceProject.countDocuments(freelanceProjQuery) : Promise.resolve(0),
    includeFreelancerProfiles
      ? FreelancerProfile.find(freelancerQuery)
          .select(
            'username displayName headline countryCode locationId pricingModel hourlyRate fixedStartingPrice currency experienceYears ratingAverage ratingCount createdAt'
          )
          .populate('locationId', 'name levelKey')
          .sort({ ratingAverage: -1, createdAt: -1 })
          .limit(fetchLimit)
          .lean()
      : Promise.resolve([]),
    includeFreelancerProfiles ? FreelancerProfile.countDocuments(freelancerQuery) : Promise.resolve(0),
    includeBlog
      ? BlogPost.find(blogQuery)
          .select('title slug excerpt countryCode relatedPortal tags publishedAt')
          .sort({ publishedAt: -1, createdAt: -1 })
          .limit(fetchLimit)
          .lean()
      : Promise.resolve([]),
    includeBlog ? BlogPost.countDocuments(blogQuery) : Promise.resolve(0)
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

  const mappedFreelanceProjects = freelanceProjects.map((proj) => ({
    itemType: 'FREELANCE_PROJECT',
    itemId: proj._id.toString(),
    portalCode: 'FREELANCE',
    portalLabel: 'Freelance Project',
    title: proj.title,
    organization: `${proj.pricingType} • ${proj.currency} ${proj.budgetMin}–${proj.budgetMax}`,
    countryCode: proj.countryCode,
    locationLabel:
      proj.workMode === 'REMOTE'
        ? `Remote (${proj.countryCode})`
        : proj.locationId?.name || proj.countryCode,
    dateLabel: proj.deadlineAt ? `Deadline: ${new Date(proj.deadlineAt).toLocaleDateString()}` : null,
    verified: true,
    verifiedAt: proj.publishedAt || null,
    tags: [proj.pricingType, proj.workMode, proj.experienceLevel],
    publishedAt: proj.publishedAt || proj.createdAt,
    route: `/freelance/projects/${proj.slug}`
  }));

  const mappedFreelancers = freelancerProfiles.map((fl) => ({
    itemType: 'FREELANCER_PROFILE',
    itemId: fl._id.toString(),
    portalCode: 'FREELANCE',
    portalLabel: 'Freelancer',
    title: `${fl.displayName} — ${fl.headline}`,
    organization: `@${fl.username}`,
    countryCode: fl.countryCode,
    locationLabel: fl.locationId?.name || fl.countryCode,
    dateLabel: `${fl.experienceYears} yrs exp`,
    verified: true,
    verifiedAt: null,
    tags: [
      fl.pricingModel,
      fl.ratingCount > 0 ? `${fl.ratingAverage}/5 (${fl.ratingCount})` : 'New Talent'
    ],
    publishedAt: fl.createdAt,
    route: `/freelance/freelancers/${fl.username}`
  }));

  const mappedBlogPosts = blogPosts.map((post) => ({
    itemType: 'BLOG_POST',
    itemId: post._id.toString(),
    portalCode: 'BLOG',
    portalLabel: 'Career Blog',
    title: post.title,
    organization: post.excerpt.slice(0, 90),
    countryCode: post.countryCode || 'GLOBAL',
    locationLabel: post.relatedPortal || 'GENERAL',
    dateLabel: post.publishedAt ? `Published ${new Date(post.publishedAt).toLocaleDateString()}` : null,
    verified: true,
    verifiedAt: post.publishedAt || null,
    tags: (post.tags || []).slice(0, 3),
    publishedAt: post.publishedAt,
    route: `/blog/${post.slug}`
  }));

  const combined = [...mappedGov, ...mappedJobs, ...mappedFreelanceProjects, ...mappedFreelancers, ...mappedBlogPosts].sort((a, b) => {
    const tA = a.publishedAt ? new Date(a.publishedAt).getTime() : 0;
    const tB = b.publishedAt ? new Date(b.publishedAt).getTime() : 0;
    return tB - tA;
  });

  const skip = (page - 1) * limit;
  const total = govTotal + privateTotal + freelanceProjTotal + freelancerTotal + blogTotal;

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

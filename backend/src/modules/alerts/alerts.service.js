import { Alert } from '../../models/alert.model.js';
import { AlertSubscription } from '../../models/alertSubscription.model.js';
import { FreelanceProject } from '../../models/freelanceProject.model.js';
import { GovernmentPost } from '../../models/governmentPost.model.js';
import { Job } from '../../models/job.model.js';
import { Location } from '../../models/location.model.js';
import { AppError } from '../../utils/appError.js';
import { createAuditLog } from '../audit/audit.service.js';
import { getHierarchiesMap } from '../locations/locations.service.js';
import { getAllPortalConfigs } from '../portals/portals.service.js';
import { ROLES } from '../rbac/rbac.constants.js';

const POST_TYPE_TO_SECTION = Object.freeze({
  JOB: { segment: 'jobs', label: 'Government Jobs', portal: 'GOV', portalLabel: 'Gov Portal' },
  RESULT: { segment: 'results', label: 'Results', portal: 'GOV', portalLabel: 'Gov Portal' },
  ADMIT_CARD: { segment: 'admit-cards', label: 'Admit Cards', portal: 'GOV', portalLabel: 'Gov Portal' },
  ANSWER_KEY: { segment: 'answer-keys', label: 'Answer Keys', portal: 'GOV', portalLabel: 'Gov Portal' },
  SCHOLARSHIP: {
    segment: 'scholarships',
    label: 'Scholarships',
    portal: 'SCHOLARSHIPS',
    portalLabel: 'Scholarships'
  },
  ADMISSION: {
    segment: 'admissions',
    label: 'Admissions',
    portal: 'ADMISSIONS',
    portalLabel: 'Admissions'
  },
  EXAM_CALENDAR: { segment: 'exam-calendars', label: 'Exam Calendar', portal: 'GOV', portalLabel: 'Gov Portal' },
  NOTIFICATION: { segment: 'notifications', label: 'Notifications', portal: 'GOV', portalLabel: 'Gov Portal' }
});

/**
 * Fetches genuine PUBLISHED, active, non-expired Government Portal listings for the ticker.
 * Never returns DRAFT, PENDING_VERIFICATION, VERIFIED-but-unpublished, REJECTED, ARCHIVED,
 * deleted, or expired records.
 *
 * @param {{ countryCode?: string, limit?: number }} filters
 */
export async function getTickerAlerts(filters = {}) {
  const limit = Math.min(30, Math.max(1, Number(filters.limit) || 15));
  const now = new Date();

  const govQuery = {
    isDeleted: false,
    verificationStatus: 'PUBLISHED',
    $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }]
  };
  const jobQuery = {
    isDeleted: false,
    publicationStatus: 'PUBLISHED',
    verificationStatus: 'VERIFIED',
    $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }]
  };

  if (filters.countryCode) {
    const code = filters.countryCode.toUpperCase();
    govQuery.countryCode = code;
    jobQuery.countryCode = code;
  }

  const { portals } = await getAllPortalConfigs();
  const govEnabled = Boolean(portals.GOV?.enabled);
  const privateEnabled = Boolean(portals.PRIVATE?.enabled);
  const freelanceEnabled = Boolean(portals.FREELANCE?.enabled);

  const freelanceQuery = {
    isDeleted: false,
    moderationStatus: 'APPROVED',
    projectStatus: 'OPEN',
    $or: [{ deadlineAt: null }, { deadlineAt: { $gt: now } }]
  };
  if (filters.countryCode) {
    freelanceQuery.countryCode = filters.countryCode.toUpperCase();
  }

  const [posts, jobs, freelanceProjects] = await Promise.all([
    govEnabled
      ? GovernmentPost.find(govQuery)
          .populate('locationIds', 'name levelKey')
          .sort({ publishedAt: -1, createdAt: -1 })
          .limit(limit)
          .lean()
      : Promise.resolve([]),
    privateEnabled
      ? Job.find(jobQuery)
          .populate('locationIds', 'name levelKey')
          .sort({ publishedAt: -1, createdAt: -1 })
          .limit(limit)
          .lean()
      : Promise.resolve([]),
    freelanceEnabled
      ? FreelanceProject.find(freelanceQuery)
          .populate('locationId', 'name levelKey')
          .sort({ publishedAt: -1, createdAt: -1 })
          .limit(limit)
          .lean()
      : Promise.resolve([])
  ]);

  const govAlerts = posts.map((post) => {
    const section = POST_TYPE_TO_SECTION[post.postType] || {
      segment: 'jobs',
      label: 'Government Jobs',
      portal: 'GOV',
      portalLabel: 'Gov Portal'
    };
    const countryLower = post.countryCode.toLowerCase();
    const portalRoute =
      section.portal === 'GOV'
        ? `/gov/${countryLower}`
        : `/gov/${countryLower}/${section.segment}`;
    const locationLabel = post.isNational
      ? 'National'
      : post.locationIds?.map((l) => l.name).join(', ') || post.countryCode;

    return {
      id: post._id.toString(),
      title: post.title,
      postType: post.postType,
      portal: section.portal,
      portalLabel: section.portalLabel,
      portalRoute,
      categoryLabel: section.label,
      countryCode: post.countryCode,
      locationLabel,
      publishedAt: post.publishedAt,
      route: `/gov/${countryLower}/${section.segment}/${post.slug}`
    };
  });

  const jobAlerts = jobs.map((job) => {
    const locationLabel =
      job.workMode === 'REMOTE'
        ? 'Remote'
        : job.locationIds?.map((l) => l.name).join(', ') || job.countryCode;

    return {
      id: job._id.toString(),
      title: job.title,
      postType: 'PRIVATE_JOB',
      portal: 'PRIVATE_JOBS',
      portalLabel: 'Private Jobs',
      portalRoute: '/jobs',
      categoryLabel: 'Private Jobs',
      countryCode: job.countryCode,
      locationLabel,
      publishedAt: job.publishedAt,
      route: `/jobs/detail/${job.slug}`
    };
  });

  const freelanceAlerts = freelanceProjects.map((proj) => ({
    id: proj._id.toString(),
    title: proj.title,
    postType: 'FREELANCE_PROJECT',
    portal: 'FREELANCE',
    portalLabel: 'Freelance',
    portalRoute: '/freelance/projects',
    categoryLabel: 'Freelance Projects',
    countryCode: proj.countryCode,
    locationLabel: proj.workMode === 'REMOTE' ? 'Remote' : proj.locationId?.name || proj.countryCode,
    publishedAt: proj.publishedAt || proj.createdAt,
    route: `/freelance/projects/${proj.slug}`
  }));

  return [...govAlerts, ...jobAlerts, ...freelanceAlerts]
    .sort((a, b) => {
      const timeA = a.publishedAt ? new Date(a.publishedAt).getTime() : 0;
      const timeB = b.publishedAt ? new Date(b.publishedAt).getTime() : 0;
      return timeB - timeA;
    })
    .slice(0, limit);
}

/**
 * Retrieves the authenticated user's own alert subscription preferences.
 *
 * @param {string} userId
 */
export async function getUserAlertPreferences(userId) {
  const sub = await AlertSubscription.findOne({ userId })
    .populate('locationIds', 'name levelKey countryCode')
    .lean();

  if (!sub) {
    return {
      countries: [],
      locationIds: [],
      postTypes: [],
      portals: ['GOV', 'PRIVATE'],
      categoryIds: [],
      qualifications: [],
      keywords: '',
      isActive: false,
      digestFrequency: 'OFF',
      emailDigestConsent: false,
      digestTimezone: 'UTC',
      digestPreferredHour: 8,
      version: 0
    };
  }

  return {
    id: sub._id.toString(),
    countries: sub.countries || [],
    locationIds: (sub.locationIds || []).map((l) => l._id.toString()),
    locations: sub.locationIds || [],
    postTypes: sub.postTypes || [],
    portals: sub.portals || ['GOV', 'PRIVATE'],
    categoryIds: (sub.categoryIds || []).map((c) => c.toString()),
    qualifications: sub.qualifications || [],
    keywords: sub.keywords || '',
    isActive: Boolean(sub.isActive),
    digestFrequency: sub.digestFrequency || 'OFF',
    emailDigestConsent: Boolean(sub.emailDigestConsent),
    emailDigestConsentedAt: sub.emailDigestConsentedAt || null,
    digestTimezone: sub.digestTimezone || 'UTC',
    digestPreferredHour: sub.digestPreferredHour ?? 8,
    lastDigestedAt: sub.lastDigestedAt || null,
    version: sub.__v ?? 0,
    updatedAt: sub.updatedAt
  };
}

/**
 * Creates or updates the authenticated user's own alert preferences.
 * Validates country codes against configured hierarchies and verifies locationIds exist
 * and match the selected countries.
 *
 * @param {string} userId
 * @param {{
 *   countries: string[],
 *   locationIds: string[],
 *   postTypes: string[],
 *   qualifications: string[],
 *   keywords: string[],
 *   isActive: boolean,
 *   version?: number
 * }} input
 */
export async function upsertUserAlertPreferences(userId, input) {
  const uniqueCountries = [...new Set(input.countries.map((c) => c.toUpperCase()))];
  const uniqueLocationIds = [...new Set(input.locationIds)];
  const uniquePostTypes = [...new Set(input.postTypes)];
  const uniqueQualifications = [...new Set(input.qualifications.map((q) => q.trim()).filter(Boolean))];

  if (uniqueCountries.length > 0) {
    const hierarchies = await getHierarchiesMap();
    for (const code of uniqueCountries) {
      if (!hierarchies[code]) {
        throw new AppError(`Country ${code} is not configured`, 400, 'COUNTRY_NOT_CONFIGURED');
      }
    }
  }

  if (uniqueLocationIds.length > 0) {
    const locations = await Location.find({
      _id: { $in: uniqueLocationIds },
      isDeleted: false,
      isActive: true
    }).lean();

    if (locations.length !== uniqueLocationIds.length) {
      throw new AppError('One or more selected locations are invalid or inactive', 400, 'INVALID_LOCATIONS');
    }

    if (uniqueCountries.length > 0) {
      const invalidCountryLoc = locations.find((l) => !uniqueCountries.includes(l.countryCode));
      if (invalidCountryLoc) {
        throw new AppError(
          `Location "${invalidCountryLoc.name}" does not belong to selected countries`,
          400,
          'LOCATION_COUNTRY_MISMATCH'
        );
      }
    }
  }

  const uniquePortals = [...new Set((input.portals || ['GOV', 'PRIVATE']).map((p) => p.toUpperCase()))];
  const uniqueCategoryIds = [...new Set(input.categoryIds || [])];
  const emailDigestConsent = Boolean(input.emailDigestConsent);
  const digestFrequency = emailDigestConsent ? input.digestFrequency || 'OFF' : 'OFF';
  const digestTimezone = input.digestTimezone || 'UTC';
  const digestPreferredHour = input.digestPreferredHour ?? 8;

  const existing = await AlertSubscription.findOne({ userId });

  if (existing) {
    if (typeof input.version === 'number' && existing.__v !== input.version) {
      throw new AppError('Alert preferences were modified concurrently', 409, 'CONFLICT');
    }
    existing.countries = uniqueCountries;
    existing.locationIds = uniqueLocationIds;
    existing.postTypes = uniquePostTypes;
    existing.portals = uniquePortals;
    existing.categoryIds = uniqueCategoryIds;
    existing.qualifications = uniqueQualifications;
    existing.keywords = input.keywords || '';
    existing.isActive = input.isActive;
    existing.emailDigestConsent = emailDigestConsent;
    existing.digestFrequency = digestFrequency;
    if (emailDigestConsent && !existing.emailDigestConsentedAt) {
      existing.emailDigestConsentedAt = new Date();
    } else if (!emailDigestConsent) {
      existing.emailDigestConsentedAt = null;
    }
    existing.digestTimezone = digestTimezone;
    existing.digestPreferredHour = digestPreferredHour;
    await existing.save();
  } else {
    await AlertSubscription.create({
      userId,
      countries: uniqueCountries,
      locationIds: uniqueLocationIds,
      postTypes: uniquePostTypes,
      portals: uniquePortals,
      categoryIds: uniqueCategoryIds,
      qualifications: uniqueQualifications,
      keywords: input.keywords || '',
      isActive: input.isActive,
      emailDigestConsent,
      emailDigestConsentedAt: emailDigestConsent ? new Date() : null,
      digestFrequency,
      digestTimezone,
      digestPreferredHour
    });
  }

  return getUserAlertPreferences(userId);
}

/**
 * Activates or deactivates the authenticated user's own alert subscription.
 *
 * @param {string} userId
 * @param {boolean} isActive
 */
export async function toggleUserAlertStatus(userId, isActive) {
  await AlertSubscription.findOneAndUpdate(
    { userId },
    {
      $set: { isActive },
      $setOnInsert: {
        userId,
        countries: [],
        locationIds: [],
        postTypes: [],
        qualifications: [],
        keywords: ''
      }
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  return getUserAlertPreferences(userId);
}

/**
 * Escapes regex special characters for safe keyword filtering.
 *
 * @param {string} value - Raw search input.
 * @returns {string}
 */
function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Enforces delegated portal and country scope for ADMINs; OWNER bypasses scope restrictions.
 *
 * @param {{ roleCode: string, delegatedScope?: { portals?: string[], countries?: string[] } }} actor
 * @param {'GOV' | 'PRIVATE'} portalCode
 * @param {string} countryCode
 * @throws {AppError} 403 FORBIDDEN when actor is outside delegated scope.
 */
function assertAlertScope(actor, portalCode, countryCode) {
  if (actor.roleCode === ROLES.OWNER) {
    return;
  }
  const portals = actor.delegatedScope?.portals || [];
  const countries = actor.delegatedScope?.countries || [];

  if (portals.length > 0 && !portals.includes(portalCode)) {
    throw new AppError(`Access denied outside delegated ${portalCode} portal scope`, 403, 'FORBIDDEN');
  }
  if (countryCode && countries.length > 0 && !countries.includes(countryCode.toUpperCase())) {
    throw new AppError(
      `Access denied outside delegated country scope for ${countryCode}`,
      403,
      'FORBIDDEN'
    );
  }
}

/**
 * Maps a published GovernmentPost into a standardized public alert item.
 *
 * @param {Record<string, any>} post - GovernmentPost lean document.
 * @param {{ isPinned?: boolean, overrideTitle?: string }} [options]
 * @returns {Record<string, unknown>}
 */
function mapGovPostToAlert(post, options = {}) {
  const section = POST_TYPE_TO_SECTION[post.postType] || {
    segment: 'jobs',
    label: 'Government Jobs',
    portal: 'GOV',
    portalLabel: 'Gov Portal'
  };
  const countryLower = post.countryCode.toLowerCase();
  const locationLabel = post.isNational
    ? 'National'
    : post.locationIds?.map((l) => l.name).join(', ') || post.countryCode;

  return {
    id: post._id.toString(),
    targetType: 'GOV_POST',
    title: options.overrideTitle || post.title,
    organization: post.departmentName,
    postType: post.postType,
    portal: 'GOV',
    portalLabel: 'Government Portal',
    categoryLabel: section.label,
    countryCode: post.countryCode,
    locationLabel,
    isPinned: Boolean(options.isPinned),
    publishedAt: post.publishedAt,
    route: `/gov/${countryLower}/${section.segment}/${post.slug}`
  };
}

/**
 * Maps a published Private Job into a standardized public alert item.
 *
 * @param {Record<string, any>} job - Job lean document.
 * @param {{ isPinned?: boolean, overrideTitle?: string }} [options]
 * @returns {Record<string, unknown>}
 */
function mapJobToAlert(job, options = {}) {
  const locationLabel =
    job.workMode === 'REMOTE'
      ? `Remote (${job.countryCode})`
      : job.locationIds?.map((l) => l.name).join(', ') || job.countryCode;

  return {
    id: job._id.toString(),
    targetType: 'JOB',
    title: options.overrideTitle || job.title,
    organization: job.companyName,
    postType: 'PRIVATE_JOB',
    portal: 'PRIVATE',
    portalLabel: 'Private Jobs',
    categoryLabel: 'Private Jobs',
    countryCode: job.countryCode,
    locationLabel,
    isPinned: Boolean(options.isPinned),
    publishedAt: job.publishedAt,
    route: `/jobs/detail/${job.slug}`
  };
}

/**
 * Retrieves paginated public alerts for `/alerts` combining active curated/pinned alerts
 * (referencing live published listings) with live published Government Posts and Private Jobs.
 * Respects disabled portals and optional authenticated user alert preferences.
 *
 * @param {{
 *   portal?: 'GOV' | 'PRIVATE',
 *   countryCode?: string,
 *   postType?: string,
 *   usePreferences?: boolean,
 *   page?: number,
 *   limit?: number
 * }} filters
 * @param {string | null} [userId]
 * @returns {Promise<{
 *   items: Array<Record<string, unknown>>,
 *   meta: { page: number, limit: number, total: number, totalPages: number },
 *   disabledPortals: string[],
 *   preferencesApplied: boolean
 * }>}
 * @throws {AppError} 503 PORTAL_DISABLED if filtering specifically for a disabled portal.
 */
export async function getAlertsHub(filters = {}, userId = null) {
  const { portals } = await getAllPortalConfigs();
  const govEnabled = Boolean(portals.GOV?.enabled);
  const privateEnabled = Boolean(portals.PRIVATE?.enabled);
  const freelanceEnabled = Boolean(portals.FREELANCE?.enabled);

  const disabledPortals = [];
  if (!govEnabled) disabledPortals.push('GOV');
  if (!privateEnabled) disabledPortals.push('PRIVATE');
  if (!freelanceEnabled) disabledPortals.push('FREELANCE');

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

  let preferencesApplied = false;
  let prefCountries = [];
  let prefPostTypes = [];
  let prefKeywordRegex = null;

  if (filters.usePreferences && userId) {
    const sub = await AlertSubscription.findOne({ userId, isActive: true }).lean();
    if (sub) {
      preferencesApplied = true;
      prefCountries = sub.countries || [];
      prefPostTypes = sub.postTypes || [];
      if (sub.keywords?.trim()) {
        prefKeywordRegex = new RegExp(escapeRegex(sub.keywords.trim()), 'i');
      }
    }
  }

  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(30, Math.max(1, Number(filters.limit) || 15));
  const now = new Date();

  const includeGov =
    govEnabled &&
    (!filters.portal || filters.portal === 'GOV') &&
    filters.postType !== 'PRIVATE_JOB' &&
    filters.postType !== 'FREELANCE_PROJECT';
  const includePrivate =
    privateEnabled &&
    (!filters.portal || filters.portal === 'PRIVATE') &&
    (!filters.postType || filters.postType === 'PRIVATE_JOB');
  const includeFreelance =
    freelanceEnabled &&
    (!filters.portal || filters.portal === 'FREELANCE') &&
    (!filters.postType || filters.postType === 'FREELANCE_PROJECT');

  if (!includeGov && !includePrivate && !includeFreelance) {
    return {
      items: [],
      meta: { page, limit, total: 0, totalPages: 1 },
      disabledPortals,
      preferencesApplied
    };
  }

  const enabledPortalCodes = [];
  if (includeGov) enabledPortalCodes.push('GOV');
  if (includePrivate) enabledPortalCodes.push('PRIVATE');
  if (includeFreelance) enabledPortalCodes.push('FREELANCE');

  // 1. Curated / Pinned alerts (active, non-deleted, non-expired, within enabled portals)
  const curatedQuery = {
    isDeleted: false,
    isActive: true,
    portalCode: { $in: enabledPortalCodes },
    $and: [{ $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] }]
  };
  if (filters.countryCode) {
    curatedQuery.countryCode = filters.countryCode;
  } else if (prefCountries.length > 0) {
    curatedQuery.countryCode = { $in: prefCountries };
  }
  if (filters.postType) {
    curatedQuery.postType = filters.postType;
  }
  if (prefKeywordRegex) {
    curatedQuery.title = prefKeywordRegex;
  }

  const curatedAlertsRaw = await Alert.find(curatedQuery)
    .populate({
      path: 'targetId',
      populate: { path: 'locationIds', select: 'name levelKey' }
    })
    .sort({ isPinned: -1, pinnedAt: -1, createdAt: -1 })
    .limit(50)
    .lean();

  const seenTargets = new Set();
  const curatedItems = [];

  for (const row of curatedAlertsRaw) {
    const target = row.targetId;
    if (!target || target.isDeleted) continue;
    if (target.expiresAt && new Date(target.expiresAt) <= now) continue;

    if (row.targetType === 'GOV_POST') {
      if (target.verificationStatus !== 'PUBLISHED') continue;
      const key = `GOV_POST:${target._id.toString()}`;
      if (seenTargets.has(key)) continue;
      seenTargets.add(key);
      curatedItems.push(mapGovPostToAlert(target, { isPinned: row.isPinned, overrideTitle: row.title }));
    } else if (row.targetType === 'JOB') {
      if (target.publicationStatus !== 'PUBLISHED' || target.verificationStatus !== 'VERIFIED') continue;
      const key = `JOB:${target._id.toString()}`;
      if (seenTargets.has(key)) continue;
      seenTargets.add(key);
      curatedItems.push(mapJobToAlert(target, { isPinned: row.isPinned, overrideTitle: row.title }));
    }
  }

  // 2. Live published listings
  const govQuery = {
    isDeleted: false,
    verificationStatus: 'PUBLISHED',
    $and: [{ $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] }]
  };
  const jobQuery = {
    isDeleted: false,
    publicationStatus: 'PUBLISHED',
    verificationStatus: 'VERIFIED',
    $and: [{ $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] }]
  };

  if (filters.countryCode) {
    govQuery.countryCode = filters.countryCode;
    jobQuery.countryCode = filters.countryCode;
  } else if (prefCountries.length > 0) {
    govQuery.countryCode = { $in: prefCountries };
    jobQuery.countryCode = { $in: prefCountries };
  }

  if (filters.postType && filters.postType !== 'PRIVATE_JOB' && filters.postType !== 'FREELANCE_PROJECT') {
    govQuery.postType = filters.postType;
  } else if (prefPostTypes.length > 0) {
    govQuery.postType = { $in: prefPostTypes };
  }

  const freelanceQuery = {
    isDeleted: false,
    moderationStatus: 'APPROVED',
    projectStatus: 'OPEN',
    $and: [{ $or: [{ deadlineAt: null }, { deadlineAt: { $gt: now } }] }]
  };
  if (filters.countryCode) {
    freelanceQuery.countryCode = filters.countryCode;
  } else if (prefCountries.length > 0) {
    freelanceQuery.countryCode = { $in: prefCountries };
  }
  if (prefKeywordRegex) {
    govQuery.$and.push({ $or: [{ title: prefKeywordRegex }, { departmentName: prefKeywordRegex }] });
    jobQuery.$and.push({ $or: [{ title: prefKeywordRegex }, { companyName: prefKeywordRegex }] });
    freelanceQuery.$and.push({ $or: [{ title: prefKeywordRegex }, { description: prefKeywordRegex }] });
  }

  const fetchLimit = page * limit + curatedItems.length;

  const [govPosts, govTotal, jobs, jobTotal, freelanceProjects, freelanceTotal] = await Promise.all([
    includeGov
      ? GovernmentPost.find(govQuery)
          .populate('locationIds', 'name levelKey')
          .sort({ publishedAt: -1, createdAt: -1 })
          .limit(fetchLimit)
          .lean()
      : Promise.resolve([]),
    includeGov ? GovernmentPost.countDocuments(govQuery) : Promise.resolve(0),
    includePrivate
      ? Job.find(jobQuery)
          .populate('locationIds', 'name levelKey')
          .sort({ publishedAt: -1, createdAt: -1 })
          .limit(fetchLimit)
          .lean()
      : Promise.resolve([]),
    includePrivate ? Job.countDocuments(jobQuery) : Promise.resolve(0),
    includeFreelance
      ? FreelanceProject.find(freelanceQuery)
          .populate('locationId', 'name levelKey')
          .sort({ publishedAt: -1, createdAt: -1 })
          .limit(fetchLimit)
          .lean()
      : Promise.resolve([]),
    includeFreelance ? FreelanceProject.countDocuments(freelanceQuery) : Promise.resolve(0)
  ]);

  const liveItems = [];
  for (const post of govPosts) {
    const key = `GOV_POST:${post._id.toString()}`;
    if (!seenTargets.has(key)) {
      liveItems.push(mapGovPostToAlert(post));
    }
  }
  for (const job of jobs) {
    const key = `JOB:${job._id.toString()}`;
    if (!seenTargets.has(key)) {
      liveItems.push(mapJobToAlert(job));
    }
  }
  for (const proj of freelanceProjects) {
    const key = `FREELANCE_PROJECT:${proj._id.toString()}`;
    if (!seenTargets.has(key)) {
      liveItems.push({
        id: proj._id.toString(),
        targetType: 'FREELANCE_PROJECT',
        title: proj.title,
        organization: proj.clientName || 'Freelance Client',
        postType: 'FREELANCE_PROJECT',
        portal: 'FREELANCE',
        portalLabel: 'Freelancing Marketplace',
        categoryLabel: 'Freelance Project',
        countryCode: proj.countryCode,
        locationLabel: proj.workMode === 'REMOTE' ? 'Remote' : proj.locationId?.name || proj.countryCode,
        publishedAt: proj.publishedAt || proj.createdAt,
        isPinned: false,
        route: `/freelance/projects/${proj.slug}`,
        source: 'LIVE'
      });
    }
  }

  liveItems.sort((a, b) => {
    const tA = a.publishedAt ? new Date(a.publishedAt).getTime() : 0;
    const tB = b.publishedAt ? new Date(b.publishedAt).getTime() : 0;
    return tB - tA;
  });

  const combined = [...curatedItems, ...liveItems];
  const skip = (page - 1) * limit;
  const total = govTotal + jobTotal + freelanceTotal;

  return {
    items: combined.slice(skip, skip + limit),
    meta: {
      page,
      limit,
      total: Math.max(total, combined.length),
      totalPages: Math.max(1, Math.ceil(Math.max(total, combined.length) / limit))
    },
    disabledPortals,
    preferencesApplied
  };
}

/**
 * Lists curated alerts for the Admin Alerts Console, scoped by Admin's delegated portals/countries.
 *
 * @param {{ roleCode: string, delegatedScope?: { portals?: string[], countries?: string[] } }} actor
 * @param {Record<string, any>} filters
 * @returns {Promise<{ items: Array<Record<string, unknown>>, meta: Record<string, number> }>}
 */
export async function listAdminAlerts(actor, filters = {}) {
  const query = { isDeleted: false };

  if (actor.roleCode !== ROLES.OWNER) {
    const portals = actor.delegatedScope?.portals || [];
    const countries = actor.delegatedScope?.countries || [];
    if (portals.length > 0) {
      query.portalCode = { $in: portals };
    }
    if (countries.length > 0) {
      query.countryCode = { $in: countries };
    }
  }

  if (filters.portalCode) {
    assertAlertScope(actor, filters.portalCode, filters.countryCode || '');
    query.portalCode = filters.portalCode;
  }
  if (filters.countryCode) {
    if (actor.roleCode !== ROLES.OWNER) {
      const countries = actor.delegatedScope?.countries || [];
      if (countries.length > 0 && !countries.includes(filters.countryCode)) {
        throw new AppError(
          `Access denied outside delegated country scope for ${filters.countryCode}`,
          403,
          'FORBIDDEN'
        );
      }
    }
    query.countryCode = filters.countryCode;
  }
  if (filters.isPinned === 'true' || filters.isPinned === 'false') {
    query.isPinned = filters.isPinned === 'true';
  }
  if (filters.isActive === 'true' || filters.isActive === 'false') {
    query.isActive = filters.isActive === 'true';
  }
  if (filters.q) {
    query.title = new RegExp(escapeRegex(filters.q), 'i');
  }

  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(filters.limit) || 20));
  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    Alert.find(query)
      .populate('targetId', 'title slug countryCode postType companyName departmentName')
      .populate('createdBy', 'fullName roleCode')
      .sort({ isPinned: -1, pinnedAt: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Alert.countDocuments(query)
  ]);

  return {
    items,
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
  };
}

/**
 * Returns a single curated alert for Admin/Owner inspection, enforcing delegated scope.
 *
 * @param {{ roleCode: string, delegatedScope?: { portals?: string[], countries?: string[] } }} actor
 * @param {string} alertId
 * @returns {Promise<Record<string, unknown>>}
 */
export async function getAdminAlertDetail(actor, alertId) {
  const alert = await Alert.findOne({ _id: alertId, isDeleted: false })
    .populate('targetId', 'title slug countryCode postType companyName departmentName')
    .populate('createdBy', 'fullName roleCode')
    .populate('updatedBy', 'fullName roleCode')
    .lean();

  if (!alert) {
    throw new AppError('Alert not found', 404, 'ALERT_NOT_FOUND');
  }

  assertAlertScope(actor, alert.portalCode, alert.countryCode);
  return alert;
}

/**
 * Looks up published Government Posts or Private Jobs within the Admin's scope for alert creation.
 *
 * @param {{ roleCode: string, delegatedScope?: { portals?: string[], countries?: string[] } }} actor
 * @param {{ targetType: 'GOV_POST' | 'JOB', q?: string, limit?: number }} queryInput
 * @returns {Promise<Array<Record<string, unknown>>>}
 */
export async function lookupAlertTargets(actor, queryInput) {
  const portalCode = queryInput.targetType === 'GOV_POST' ? 'GOV' : 'PRIVATE';
  assertAlertScope(actor, portalCode, '');

  const countries = actor.roleCode === ROLES.OWNER ? [] : actor.delegatedScope?.countries || [];
  const limit = Math.min(25, Math.max(1, Number(queryInput.limit) || 15));
  const keywordRegex = queryInput.q ? new RegExp(escapeRegex(queryInput.q), 'i') : null;

  if (queryInput.targetType === 'GOV_POST') {
    const query = { isDeleted: false, verificationStatus: 'PUBLISHED' };
    if (countries.length > 0) query.countryCode = { $in: countries };
    if (keywordRegex) query.title = keywordRegex;

    const posts = await GovernmentPost.find(query)
      .select('title slug countryCode postType departmentName publishedAt')
      .sort({ publishedAt: -1 })
      .limit(limit)
      .lean();

    return posts.map((p) => ({
      targetType: 'GOV_POST',
      targetId: p._id.toString(),
      title: p.title,
      organization: p.departmentName,
      countryCode: p.countryCode,
      postType: p.postType
    }));
  }

  const query = {
    isDeleted: false,
    publicationStatus: 'PUBLISHED',
    verificationStatus: 'VERIFIED'
  };
  if (countries.length > 0) query.countryCode = { $in: countries };
  if (keywordRegex) query.title = keywordRegex;

  const jobs = await Job.find(query)
    .select('title slug countryCode companyName publishedAt')
    .sort({ publishedAt: -1 })
    .limit(limit)
    .lean();

  return jobs.map((j) => ({
    targetType: 'JOB',
    targetId: j._id.toString(),
    title: j.title,
    organization: j.companyName,
    countryCode: j.countryCode,
    postType: 'PRIVATE_JOB'
  }));
}

/**
 * Creates a curated alert referencing a published GovernmentPost or Job.
 *
 * @param {{ id: string, roleCode: string, delegatedScope?: { portals?: string[], countries?: string[] } }} actor
 * @param {{ targetType: 'GOV_POST' | 'JOB', targetId: string, title?: string, isActive?: boolean, expiresAt?: Date | null }} input
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} [context]
 * @returns {Promise<Record<string, unknown>>}
 */
export async function createAdminAlert(actor, input, context = {}) {
  const portalCode = input.targetType === 'GOV_POST' ? 'GOV' : 'PRIVATE';
  const targetModel = input.targetType === 'GOV_POST' ? 'GovernmentPost' : 'Job';

  const target =
    input.targetType === 'GOV_POST'
      ? await GovernmentPost.findOne({
          _id: input.targetId,
          isDeleted: false,
          verificationStatus: 'PUBLISHED'
        }).lean()
      : await Job.findOne({
          _id: input.targetId,
          isDeleted: false,
          publicationStatus: 'PUBLISHED',
          verificationStatus: 'VERIFIED'
        }).lean();

  if (!target) {
    throw new AppError('Published target listing not found', 404, 'LISTING_NOT_FOUND');
  }

  assertAlertScope(actor, portalCode, target.countryCode);

  const created = await Alert.create({
    title: input.title || target.title,
    targetType: input.targetType,
    targetId: target._id,
    targetModel,
    portalCode,
    countryCode: target.countryCode,
    postType: input.targetType === 'GOV_POST' ? target.postType : 'PRIVATE_JOB',
    isActive: input.isActive ?? true,
    expiresAt: input.expiresAt ?? target.expiresAt ?? null,
    createdBy: actor.id
  });

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'ALERT_CREATED',
    resourceType: 'Alert',
    resourceId: created._id.toString(),
    afterSnapshot: {
      title: created.title,
      portalCode: created.portalCode,
      countryCode: created.countryCode,
      isActive: created.isActive
    },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return getAdminAlertDetail(actor, created._id.toString());
}

/**
 * Updates a curated alert's title, expiry, or active state.
 *
 * @param {{ id: string, roleCode: string, delegatedScope?: { portals?: string[], countries?: string[] } }} actor
 * @param {string} alertId
 * @param {{ title?: string, isActive?: boolean, expiresAt?: Date | null, version?: number }} input
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} [context]
 * @returns {Promise<Record<string, unknown>>}
 */
export async function updateAdminAlert(actor, alertId, input, context = {}) {
  const alert = await Alert.findOne({ _id: alertId, isDeleted: false });
  if (!alert) {
    throw new AppError('Alert not found', 404, 'ALERT_NOT_FOUND');
  }

  assertAlertScope(actor, alert.portalCode, alert.countryCode);

  if (typeof input.version === 'number' && alert.__v !== input.version) {
    throw new AppError('Alert was modified concurrently', 409, 'CONFLICT');
  }

  const beforeSnapshot = {
    title: alert.title,
    isActive: alert.isActive,
    expiresAt: alert.expiresAt
  };

  if (input.title !== undefined) alert.title = input.title;
  if (input.isActive !== undefined) alert.isActive = input.isActive;
  if (input.expiresAt !== undefined) alert.expiresAt = input.expiresAt;
  alert.updatedBy = actor.id;

  await alert.save();

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'ALERT_UPDATED',
    resourceType: 'Alert',
    resourceId: alert._id.toString(),
    beforeSnapshot,
    afterSnapshot: {
      title: alert.title,
      isActive: alert.isActive,
      expiresAt: alert.expiresAt
    },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return getAdminAlertDetail(actor, alert._id.toString());
}

/**
 * Activates or deactivates a curated alert.
 *
 * @param {{ id: string, roleCode: string, delegatedScope?: { portals?: string[], countries?: string[] } }} actor
 * @param {string} alertId
 * @param {{ isActive: boolean, version?: number }} input
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} [context]
 * @returns {Promise<Record<string, unknown>>}
 */
export async function toggleAdminAlertStatus(actor, alertId, input, context = {}) {
  const alert = await Alert.findOne({ _id: alertId, isDeleted: false });
  if (!alert) {
    throw new AppError('Alert not found', 404, 'ALERT_NOT_FOUND');
  }

  assertAlertScope(actor, alert.portalCode, alert.countryCode);

  if (typeof input.version === 'number' && alert.__v !== input.version) {
    throw new AppError('Alert was modified concurrently', 409, 'CONFLICT');
  }

  const beforeSnapshot = { isActive: alert.isActive };
  alert.isActive = input.isActive;
  alert.updatedBy = actor.id;
  await alert.save();

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'ALERT_STATUS_UPDATED',
    resourceType: 'Alert',
    resourceId: alert._id.toString(),
    beforeSnapshot,
    afterSnapshot: { isActive: alert.isActive },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return getAdminAlertDetail(actor, alert._id.toString());
}

/**
 * Pins or unpins a curated alert (requires `alerts:pin`).
 *
 * @param {{ id: string, roleCode: string, delegatedScope?: { portals?: string[], countries?: string[] } }} actor
 * @param {string} alertId
 * @param {{ isPinned: boolean, version?: number }} input
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} [context]
 * @returns {Promise<Record<string, unknown>>}
 */
export async function pinAdminAlert(actor, alertId, input, context = {}) {
  const alert = await Alert.findOne({ _id: alertId, isDeleted: false });
  if (!alert) {
    throw new AppError('Alert not found', 404, 'ALERT_NOT_FOUND');
  }

  assertAlertScope(actor, alert.portalCode, alert.countryCode);

  if (typeof input.version === 'number' && alert.__v !== input.version) {
    throw new AppError('Alert was modified concurrently', 409, 'CONFLICT');
  }

  const beforeSnapshot = { isPinned: alert.isPinned };
  alert.isPinned = input.isPinned;
  alert.pinnedAt = input.isPinned ? new Date() : null;
  alert.updatedBy = actor.id;
  await alert.save();

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'ALERT_PIN_UPDATED',
    resourceType: 'Alert',
    resourceId: alert._id.toString(),
    beforeSnapshot,
    afterSnapshot: { isPinned: alert.isPinned },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return getAdminAlertDetail(actor, alert._id.toString());
}

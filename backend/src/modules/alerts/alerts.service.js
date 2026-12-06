import { AlertSubscription } from '../../models/alertSubscription.model.js';
import { GovernmentPost } from '../../models/governmentPost.model.js';
import { Job } from '../../models/job.model.js';
import { Location } from '../../models/location.model.js';
import { AppError } from '../../utils/appError.js';
import { getHierarchiesMap } from '../locations/locations.service.js';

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

  const [posts, jobs] = await Promise.all([
    GovernmentPost.find(govQuery)
      .populate('locationIds', 'name levelKey')
      .sort({ publishedAt: -1, createdAt: -1 })
      .limit(limit)
      .lean(),
    Job.find(jobQuery)
      .populate('locationIds', 'name levelKey')
      .sort({ publishedAt: -1, createdAt: -1 })
      .limit(limit)
      .lean()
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

  return [...govAlerts, ...jobAlerts]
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
      locations: [],
      postTypes: [],
      qualifications: [],
      keywords: '',
      isActive: false,
      version: 0
    };
  }

  return {
    id: sub._id.toString(),
    countries: sub.countries || [],
    locationIds: (sub.locationIds || []).map((l) => l._id.toString()),
    locations: sub.locationIds || [],
    postTypes: sub.postTypes || [],
    qualifications: sub.qualifications || [],
    keywords: sub.keywords || '',
    isActive: Boolean(sub.isActive),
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

  const existing = await AlertSubscription.findOne({ userId });

  if (existing) {
    if (typeof input.version === 'number' && existing.__v !== input.version) {
      throw new AppError('Alert preferences were modified concurrently', 409, 'CONFLICT');
    }
    existing.countries = uniqueCountries;
    existing.locationIds = uniqueLocationIds;
    existing.postTypes = uniquePostTypes;
    existing.qualifications = uniqueQualifications;
    existing.keywords = input.keywords || '';
    existing.isActive = input.isActive;
    await existing.save();
  } else {
    await AlertSubscription.create({
      userId,
      countries: uniqueCountries,
      locationIds: uniqueLocationIds,
      postTypes: uniquePostTypes,
      qualifications: uniqueQualifications,
      keywords: input.keywords || '',
      isActive: input.isActive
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

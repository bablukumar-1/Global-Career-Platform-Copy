import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { AuditLog } from '../../models/auditLog.model.js';
import { Employer } from '../../models/employer.model.js';
import { Job, JOB_PUBLICATION_STATUSES } from '../../models/job.model.js';
import { JobApplication } from '../../models/jobApplication.model.js';
import { JobSeekerProfile } from '../../models/jobSeekerProfile.model.js';
import { LikedJob } from '../../models/likedJob.model.js';
import { Location } from '../../models/location.model.js';
import { Skill } from '../../models/skill.model.js';
import { AppError } from '../../utils/appError.js';
import { sanitizeJobHtml, stripHtmlToText } from '../../utils/htmlSanitizer.js';
import { slugify } from '../../utils/slugify.js';
import { createAuditLog } from '../audit/audit.service.js';
import { notifyMatchingSubscribers } from '../alerts/alertMatcher.service.js';
import { getHierarchiesMap } from '../locations/locations.service.js';
import { createUserNotification } from '../notifications/notifications.service.js';
import { assertPortalPublishingAllowed, getPortalAvailability } from '../portals/portals.service.js';
import { ROLES } from '../rbac/rbac.constants.js';

const SENSITIVE_QUESTION_PATTERN =
  /\b(religion|caste|race|ethnicity|marital\s*status|pregnan(?:t|cy)|sexual\s*orientation|political\s*(?:affiliation|party)|disability|medical\s*history|date\s*of\s*birth|dob|aadhaar|aadhar|social\s*security|ssn|passport\s*number|bank\s*account|credit\s*card|pan\s*card)\b/i;

/**
 * Normalizes, sanitizes, and checks screening questions for OD-61 compliance.
 *
 * @param {Array<object>} questions
 * @param {'INTERNAL' | 'EXTERNAL'} applyMode
 */
function prepareScreeningQuestions(questions = [], applyMode = 'EXTERNAL') {
  if (!Array.isArray(questions) || questions.length === 0) {
    return [];
  }
  if (applyMode !== 'INTERNAL') {
    throw new AppError(
      'Screening questions are only allowed for INTERNAL applications',
      400,
      'SCREENING_QUESTIONS_INTERNAL_ONLY'
    );
  }
  if (questions.length > 5) {
    throw new AppError('Maximum 5 screening questions allowed per job', 400, 'TOO_MANY_QUESTIONS');
  }

  return questions.map((q) => {
    const prompt = stripHtmlToText(String(q.prompt || '')).slice(0, 300);
    if (prompt.length < 5) {
      throw new AppError('Screening question prompt must be at least 5 characters', 400, 'INVALID_QUESTION');
    }
    if (SENSITIVE_QUESTION_PATTERN.test(prompt)) {
      throw new AppError(
        `Screening question "${prompt}" requests sensitive, PII, or discriminatory information`,
        400,
        'SENSITIVE_SCREENING_QUESTION'
      );
    }
    const options =
      q.type === 'SINGLE_CHOICE'
        ? (q.options || []).map((o) => stripHtmlToText(String(o || '')).slice(0, 120)).filter(Boolean)
        : [];
    return {
      questionId: q.questionId || crypto.randomUUID(),
      prompt,
      type: q.type,
      required: Boolean(q.required),
      options
    };
  });
}

/**
 * Validates and freezes candidate screening answers against job screeningQuestions.
 *
 * @param {Array<object>} jobQuestions
 * @param {Array<{ questionId: string, answer: string }>} submittedAnswers
 */
function buildValidatedScreeningAnswers(jobQuestions = [], submittedAnswers = []) {
  const qMap = new Map(jobQuestions.map((q) => [q.questionId, q]));
  const answerMap = new Map();

  for (const item of submittedAnswers || []) {
    const q = qMap.get(item.questionId);
    if (!q) {
      throw new AppError(`Unknown screening question: ${item.questionId}`, 400, 'INVALID_SCREENING_ANSWER');
    }
    const cleanAnswer = stripHtmlToText(String(item.answer || '')).slice(0, 1000);
    if (cleanAnswer.length > 0) {
      answerMap.set(q.questionId, cleanAnswer);
    }
  }

  const frozen = [];
  for (const q of jobQuestions) {
    const raw = answerMap.get(q.questionId) || '';
    if (!raw) {
      if (q.required) {
        throw new AppError(`Answer required for screening question: ${q.prompt}`, 400, 'SCREENING_ANSWER_REQUIRED');
      }
      continue;
    }

    let normalized = raw;
    if (q.type === 'YES_NO') {
      const upper = raw.toUpperCase();
      if (upper !== 'YES' && upper !== 'NO') {
        throw new AppError(`YES_NO answer must be YES or NO for: ${q.prompt}`, 400, 'INVALID_SCREENING_ANSWER');
      }
      normalized = upper;
    } else if (q.type === 'SINGLE_CHOICE') {
      if (!Array.isArray(q.options) || !q.options.includes(raw)) {
        throw new AppError(`Answer must match a valid option for: ${q.prompt}`, 400, 'INVALID_SCREENING_ANSWER');
      }
    }

    frozen.push({
      questionId: q.questionId,
      questionPrompt: q.prompt,
      questionType: q.type,
      answer: normalized
    });
  }

  return frozen;
}

/**
 * Enforces PRIVATE portal + optional country scope for delegated ADMINs.
 * OWNER bypasses scope checks.
 */
function assertPrivateJobScope(actor, countryCode) {
  if (actor.roleCode === ROLES.OWNER) {
    return;
  }
  const portals = actor.delegatedScope?.portals || [];
  const countries = actor.delegatedScope?.countries || [];
  if (!portals.includes('PRIVATE')) {
    throw new AppError('Access denied outside delegated PRIVATE portal scope', 403, 'FORBIDDEN');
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
 * Validates country and locationIds consistency against configured hierarchies.
 */
async function validateCountryAndLocations(countryCode, locationIds = []) {
  const code = countryCode.toUpperCase();
  const hierarchies = await getHierarchiesMap();
  if (!hierarchies[code]) {
    throw new AppError(`Country ${code} is not configured`, 400, 'COUNTRY_NOT_CONFIGURED');
  }
  if (locationIds.length > 0) {
    const count = await Location.countDocuments({
      _id: { $in: locationIds },
      countryCode: code,
      isDeleted: false,
      isActive: true
    });
    if (count !== locationIds.length) {
      throw new AppError(
        'One or more locations do not belong to the selected country',
        400,
        'INVALID_LOCATIONS'
      );
    }
  }
}

/**
 * Retrieves the authenticated Employer's own company profile.
 */
export async function getOwnEmployerProfile(userId) {
  return Employer.findOne({ userId, isDeleted: false })
    .populate('locationId', 'name levelKey countryCode')
    .populate('industryCategoryId', 'name slug')
    .lean();
}

/**
 * Creates or updates the authenticated Employer's company profile.
 */
export async function upsertEmployerProfile(userId, input, context = {}) {
  await validateCountryAndLocations(
    input.countryCode,
    input.locationId ? [input.locationId] : []
  );

  const existing = await Employer.findOne({ userId, isDeleted: false });
  if (existing) {
    if (typeof input.version === 'number' && existing.__v !== input.version) {
      throw new AppError('Employer profile was modified concurrently', 409, 'CONFLICT');
    }
    existing.companyName = input.companyName;
    existing.description = input.description ?? '';
    existing.website = input.website ?? null;
    existing.industryCategoryId = input.industryCategoryId ?? null;
    existing.companySize = input.companySize ?? null;
    existing.countryCode = input.countryCode.toUpperCase();
    existing.locationId = input.locationId ?? null;
    existing.logoUrl = input.logoUrl ?? null;
    existing.contactEmail = input.contactEmail ?? null;
    existing.contactPhone = input.contactPhone ?? null;
    if (['REJECTED', 'MORE_INFO_REQUIRED'].includes(existing.verificationStatus)) {
      existing.verificationStatus = 'PENDING';
      existing.verificationNote = null;
    }
    await existing.save();

    await createAuditLog({
      actorId: userId,
      actorRole: ROLES.EMPLOYER,
      action: 'EMPLOYER_PROFILE_UPDATED',
      resourceType: 'Employer',
      resourceId: existing._id.toString(),
      ipAddress: context.ipAddress ?? null,
      userAgent: context.userAgent ?? null
    });
    return existing.toObject();
  }

  const baseSlug = slugify(input.companyName) || 'employer';
  const uniqueSlug = `${baseSlug}-${crypto.randomBytes(3).toString('hex')}`;

  const created = await Employer.create({
    userId,
    companyName: input.companyName,
    slug: uniqueSlug,
    description: input.description ?? '',
    website: input.website ?? null,
    industryCategoryId: input.industryCategoryId ?? null,
    companySize: input.companySize ?? null,
    countryCode: input.countryCode.toUpperCase(),
    locationId: input.locationId ?? null,
    logoUrl: input.logoUrl ?? null,
    contactEmail: input.contactEmail ?? null,
    contactPhone: input.contactPhone ?? null,
    verificationStatus: 'PENDING'
  });

  await createAuditLog({
    actorId: userId,
    actorRole: ROLES.EMPLOYER,
    action: 'EMPLOYER_PROFILE_CREATED',
    resourceType: 'Employer',
    resourceId: created._id.toString(),
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return created.toObject();
}

/**
 * Employer creates a job as DRAFT or PENDING_REVIEW (never auto-approved or auto-published).
 */
export async function createEmployerJob(userId, input, context = {}) {
  const { enabled: privateEnabled } = await getPortalAvailability('PRIVATE');
  if (!privateEnabled) {
    throw new AppError(
      'Creating new jobs is blocked while Global Private Jobs is disabled',
      503,
      'PORTAL_DISABLED'
    );
  }

  const employer = await Employer.findOne({ userId, isDeleted: false }).lean();
  if (!employer) {
    throw new AppError(
      'Please create your company profile before posting a job',
      400,
      'EMPLOYER_PROFILE_REQUIRED'
    );
  }

  await validateCountryAndLocations(input.countryCode, input.locationIds);

  const sanitizedDescription = sanitizeJobHtml(input.description);
  if (!sanitizedDescription || stripHtmlToText(sanitizedDescription).length < 20) {
    throw new AppError(
      'Job description must contain at least 20 characters of safe readable text',
      400,
      'INVALID_JOB_DESCRIPTION'
    );
  }

  const baseSlug = slugify(input.title) || 'job';
  const uniqueSlug = `${baseSlug}-${crypto.randomBytes(3).toString('hex')}`;
  const publicationStatus = input.submitForReview ? 'PENDING_REVIEW' : 'DRAFT';
  const screeningQuestions = prepareScreeningQuestions(input.screeningQuestions || [], input.applyMode || 'EXTERNAL');

  const created = await Job.create({
    ...input,
    description: sanitizedDescription,
    responsibilities: sanitizeJobHtml(input.responsibilities),
    requirements: sanitizeJobHtml(input.requirements),
    qualifications: sanitizeJobHtml(input.qualifications),
    additionalInfo: sanitizeJobHtml(input.additionalInfo),
    screeningQuestions,
    screeningQuestionFlags: [],
    slug: uniqueSlug,
    employerId: employer._id,
    companyName: employer.companyName,
    countryCode: input.countryCode.toUpperCase(),
    verificationStatus: 'PENDING',
    publicationStatus,
    publishedAt: null,
    createdBy: userId,
    updatedBy: userId,
    auditHistory: [
      {
        action: `CREATED_${publicationStatus}`,
        actorId: userId,
        actorRole: ROLES.EMPLOYER,
        note: 'Initial job submission'
      }
    ]
  });

  await createAuditLog({
    actorId: userId,
    actorRole: ROLES.EMPLOYER,
    action: 'PRIVATE_JOB_CREATED',
    resourceType: 'Job',
    resourceId: created._id.toString(),
    afterSnapshot: {
      publicationStatus: created.publicationStatus,
      countryCode: created.countryCode
    },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return created.toObject();
}

/**
 * Returns live database-backed hiring overview metrics for the authenticated Employer.
 * Never returns fake or hardcoded numbers; strictly scoped to `employer._id`.
 *
 * @param {string} userId
 */
export async function getEmployerOverview(userId) {
  const employer = await Employer.findOne({ userId, isDeleted: false }).lean();
  if (!employer) {
    return {
      hasProfile: false,
      activeJobs: 0,
      totalJobs: 0,
      pendingReviewJobs: 0,
      draftJobs: 0,
      totalApplicants: 0,
      newApplicants: 0,
      underReviewApplicants: 0,
      shortlistedApplicants: 0,
      hiredApplicants: 0
    };
  }

  const [jobStats, appStats] = await Promise.all([
    Job.aggregate([
      { $match: { employerId: employer._id, isDeleted: false } },
      { $group: { _id: '$publicationStatus', count: { $sum: 1 } } }
    ]),
    JobApplication.aggregate([
      { $match: { employerId: employer._id, applyMode: 'INTERNAL', isDeleted: false } },
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ])
  ]);

  const jobMap = new Map(jobStats.map((s) => [s._id, s.count]));
  const appMap = new Map(appStats.map((s) => [s._id, s.count]));

  const totalJobs = jobStats.reduce((sum, s) => sum + s.count, 0);
  const totalApplicants = appStats.reduce((sum, s) => sum + s.count, 0);

  return {
    hasProfile: true,
    activeJobs: jobMap.get('PUBLISHED') ?? 0,
    totalJobs,
    pendingReviewJobs: jobMap.get('PENDING_REVIEW') ?? 0,
    draftJobs: jobMap.get('DRAFT') ?? 0,
    totalApplicants,
    newApplicants: appMap.get('SUBMITTED') ?? 0,
    underReviewApplicants: appMap.get('UNDER_REVIEW') ?? 0,
    shortlistedApplicants: appMap.get('SHORTLISTED') ?? 0,
    hiredApplicants: appMap.get('HIRED') ?? 0
  };
}

/**
 * Lists jobs owned by the authenticated Employer.
 */
export async function listEmployerJobs(userId, filters = {}) {
  const employer = await Employer.findOne({ userId, isDeleted: false }).lean();
  if (!employer) {
    return { items: [], meta: { page: 1, limit: 20, total: 0, totalPages: 1 } };
  }

  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(filters.limit) || 20));
  const skip = (page - 1) * limit;

  const query = { employerId: employer._id, isDeleted: false };
  const [items, total] = await Promise.all([
    Job.find(query)
      .populate('locationIds', 'name levelKey countryCode')
      .populate('categoryId', 'name slug')
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Job.countDocuments(query)
  ]);

  let countMap = new Map();
  if (items.length > 0) {
    const counts = await JobApplication.aggregate([
      {
        $match: {
          jobId: { $in: items.map((j) => j._id) },
          applyMode: 'INTERNAL',
          isDeleted: false
        }
      },
      { $group: { _id: '$jobId', count: { $sum: 1 } } }
    ]);
    countMap = new Map(counts.map((c) => [c._id.toString(), c.count]));
  }

  return {
    items: items.map((j) => ({
      ...j,
      applicantCount: countMap.get(j._id.toString()) ?? 0
    })),
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
  };
}

/**
 * Employer updates or resubmits their own eligible job (DRAFT, REJECTED, or PENDING_REVIEW).
 * Strictly enforces employer ownership (403 on cross-employer access).
 */
export async function updateEmployerJob(userId, jobId, input, context = {}) {
  const employer = await Employer.findOne({ userId, isDeleted: false }).lean();
  if (!employer) {
    throw new AppError('Employer profile not found', 404, 'EMPLOYER_PROFILE_REQUIRED');
  }

  const job = await Job.findOne({ _id: jobId, isDeleted: false });
  if (!job) {
    throw new AppError('Job not found', 404, 'JOB_NOT_FOUND');
  }

  if (job.employerId.toString() !== employer._id.toString()) {
    throw new AppError('You do not own this job listing', 403, 'FORBIDDEN');
  }

  if (!['DRAFT', 'REJECTED', 'PENDING_REVIEW'].includes(job.publicationStatus)) {
    throw new AppError(
      `Cannot edit a job in ${job.publicationStatus} status`,
      400,
      'JOB_NOT_EDITABLE'
    );
  }

  if (typeof input.version === 'number' && job.__v !== input.version) {
    throw new AppError('Job was modified concurrently', 409, 'CONFLICT');
  }

  if (input.submitForReview) {
    const { enabled: privateEnabled } = await getPortalAvailability('PRIVATE');
    if (!privateEnabled) {
      throw new AppError(
        'Submitting jobs for review is blocked while Global Private Jobs is disabled',
        503,
        'PORTAL_DISABLED'
      );
    }
  }

  const effectiveApplyMode = input.applyMode ?? job.applyMode;
  const effectiveApplyUrl =
    input.externalApplyUrl !== undefined ? input.externalApplyUrl : job.externalApplyUrl;
  if (effectiveApplyMode === 'EXTERNAL' && !effectiveApplyUrl) {
    throw new AppError(
      'externalApplyUrl is required when applyMode is EXTERNAL',
      400,
      'EXTERNAL_APPLY_URL_REQUIRED'
    );
  }

  const targetCountry = input.countryCode || job.countryCode;
  if (input.countryCode || input.locationIds) {
    await validateCountryAndLocations(targetCountry, input.locationIds ?? job.locationIds);
  }

  const updatable = [
    'title',
    'description',
    'responsibilities',
    'requirements',
    'qualifications',
    'additionalInfo',
    'employmentType',
    'workMode',
    'experienceMinYears',
    'experienceMaxYears',
    'salaryMin',
    'salaryMax',
    'salaryCurrency',
    'skillIds',
    'categoryId',
    'countryCode',
    'locationIds',
    'applyMode',
    'externalApplyUrl',
    'sourceName',
    'sourceUrl',
    'expiresAt'
  ];

  const richTextFields = new Set([
    'description',
    'responsibilities',
    'requirements',
    'qualifications',
    'additionalInfo'
  ]);

  for (const field of updatable) {
    if (input[field] !== undefined) {
      if (richTextFields.has(field)) {
        const cleaned = sanitizeJobHtml(input[field]);
        if (field === 'description' && (!cleaned || stripHtmlToText(cleaned).length < 20)) {
          throw new AppError(
            'Job description must contain at least 20 characters of safe readable text',
            400,
            'INVALID_JOB_DESCRIPTION'
          );
        }
        job[field] = cleaned;
      } else {
        job[field] = input[field];
      }
    }
  }

  if (input.screeningQuestions !== undefined) {
    job.screeningQuestions = prepareScreeningQuestions(input.screeningQuestions, effectiveApplyMode);
    job.screeningQuestionFlags = [];
  } else if (effectiveApplyMode !== 'INTERNAL') {
    job.screeningQuestions = [];
    job.screeningQuestionFlags = [];
  }

  if (input.submitForReview) {
    job.publicationStatus = 'PENDING_REVIEW';
    job.rejectionReason = null;
    job.auditHistory.push({
      action: 'RESUBMITTED_PENDING_REVIEW',
      actorId: userId,
      actorRole: ROLES.EMPLOYER,
      note: 'Submitted for review'
    });
  }

  job.updatedBy = userId;
  await job.save();

  if (job.publicationStatus === 'PUBLISHED' && job.verificationStatus === 'VERIFIED') {
    void notifyMatchingSubscribers({
      portalCode: 'PRIVATE',
      targetType: 'JOB',
      targetId: job._id,
      title: job.title,
      countryCode: job.countryCode,
      categoryId: job.categoryId ?? null,
      locationId: job.locationId ?? null,
      actionRoute: `/jobs/${job.slug}`
    }).catch(() => {});
  }

  await createAuditLog({
    actorId: userId,
    actorRole: ROLES.EMPLOYER,
    action: 'PRIVATE_JOB_UPDATED_BY_EMPLOYER',
    resourceType: 'Job',
    resourceId: job._id.toString(),
    afterSnapshot: { publicationStatus: job.publicationStatus },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return job.toObject();
}

/**
 * Employer archives their own eligible job.
 */
export async function archiveEmployerJob(userId, jobId, context = {}) {
  const employer = await Employer.findOne({ userId, isDeleted: false }).lean();
  if (!employer) {
    throw new AppError('Employer profile not found', 404, 'EMPLOYER_PROFILE_REQUIRED');
  }

  const job = await Job.findOne({ _id: jobId, isDeleted: false });
  if (!job) {
    throw new AppError('Job not found', 404, 'JOB_NOT_FOUND');
  }
  if (job.employerId.toString() !== employer._id.toString()) {
    throw new AppError('You do not own this job listing', 403, 'FORBIDDEN');
  }

  job.publicationStatus = 'ARCHIVED';
  job.updatedBy = userId;
  job.auditHistory.push({
    action: 'ARCHIVED_BY_EMPLOYER',
    actorId: userId,
    actorRole: ROLES.EMPLOYER
  });
  await job.save();

  if (job.publicationStatus === 'PUBLISHED' && job.verificationStatus === 'VERIFIED') {
    void notifyMatchingSubscribers({
      portalCode: 'PRIVATE',
      targetType: 'JOB',
      targetId: job._id,
      title: job.title,
      countryCode: job.countryCode,
      categoryId: job.categoryId ?? null,
      locationId: job.locationId ?? null,
      actionRoute: `/jobs/${job.slug}`
    }).catch(() => {});
  }

  await createAuditLog({
    actorId: userId,
    actorRole: ROLES.EMPLOYER,
    action: 'PRIVATE_JOB_ARCHIVED_BY_EMPLOYER',
    resourceType: 'Job',
    resourceId: job._id.toString(),
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return job.toObject();
}

/**
 * Public search & filter for PUBLISHED, VERIFIED, non-deleted, non-expired Private Jobs.
 */
export async function listPublicJobs(filters = {}) {
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(filters.limit) || 12));
  const skip = (page - 1) * limit;
  const now = new Date();

  const query = {
    isDeleted: false,
    publicationStatus: 'PUBLISHED',
    verificationStatus: 'VERIFIED',
    $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }]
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
    query.locationIds = { $in: childLocations.map((l) => l._id) };
  }
  if (filters.categoryId) {
    query.categoryId = filters.categoryId;
  }
  if (filters.skillIds) {
    const ids = filters.skillIds
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^[0-9a-fA-F]{24}$/.test(s));
    if (ids.length > 0) {
      query.skillIds = { $in: ids };
    }
  }
  if (filters.employmentType) {
    query.employmentType = filters.employmentType.toUpperCase();
  }
  if (filters.workMode) {
    query.workMode = filters.workMode.toUpperCase();
  }
  if (filters.applyMode) {
    query.applyMode = filters.applyMode.toUpperCase();
  }
  if (filters.experienceYears !== undefined) {
    const exp = Number(filters.experienceYears);
    query.experienceMinYears = { $lte: exp };
    query.$and = query.$and || [];
    query.$and.push({
      $or: [{ experienceMaxYears: null }, { experienceMaxYears: { $gte: exp } }]
    });
  }
  if (filters.salaryMin !== undefined) {
    query.$and = query.$and || [];
    query.$and.push({
      $or: [{ salaryMax: { $gte: Number(filters.salaryMin) } }, { salaryMin: { $gte: Number(filters.salaryMin) } }]
    });
  }
  if (filters.salaryMax !== undefined) {
    query.salaryMin = { $lte: Number(filters.salaryMax) };
  }
  if (filters.salaryCurrency) {
    query.salaryCurrency = filters.salaryCurrency.toUpperCase();
  }
  if (filters.employerId) {
    query.employerId = filters.employerId;
  }
  if (filters.publishedAfter) {
    query.publishedAt = { $gte: new Date(filters.publishedAfter) };
  }
  if (filters.q) {
    const escaped = filters.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    query.$and = query.$and || [];
    query.$and.push({
      $or: [
        { title: { $regex: escaped, $options: 'i' } },
        { companyName: { $regex: escaped, $options: 'i' } },
        { description: { $regex: escaped, $options: 'i' } },
        { city: { $regex: escaped, $options: 'i' } },
        { stateRegion: { $regex: escaped, $options: 'i' } },
        { workLocation: { $regex: escaped, $options: 'i' } }
      ]
    });
  }

  const sortMap = {
    relevance: { publishedAt: -1, createdAt: -1, _id: -1 },
    newest: { publishedAt: -1, createdAt: -1, _id: -1 },
    salary_desc: { salaryMax: -1, salaryMin: -1, publishedAt: -1, _id: -1 },
    experience_asc: { experienceMinYears: 1, publishedAt: -1, _id: -1 }
  };
  const sortOrder = sortMap[filters.sort] || sortMap.newest;

  const [rawItems, total] = await Promise.all([
    Job.find(query)
      .populate('locationIds', 'name slug levelKey levelDepth countryCode')
      .populate('categoryId', 'name slug')
      .populate('skillIds', 'name slug')
      .sort(sortOrder)
      .skip(skip)
      .limit(limit)
      .lean(),
    Job.countDocuments(query)
  ]);

  const items = rawItems.map((j) =>
    j.salaryVisible === false
      ? { ...j, salaryMin: null, salaryMax: null, salaryCurrency: null, salaryPeriod: null }
      : j
  );

  return {
    items,
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
  };
}

/**
 * Public detail view by slug (only PUBLISHED, VERIFIED, non-deleted, non-expired).
 */
export async function getPublicJobDetail(slug) {
  const now = new Date();
  const job = await Job.findOne({
    slug: slug.toLowerCase(),
    isDeleted: false,
    publicationStatus: 'PUBLISHED',
    verificationStatus: 'VERIFIED',
    $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }]
  })
    .populate('locationIds', 'name slug levelKey levelDepth countryCode')
    .populate('categoryId', 'name slug')
    .populate('skillIds', 'name slug')
    .populate('employerId', 'companyName slug website industryCategoryId companySize description logoUrl verificationStatus')
    .lean();

  if (!job) {
    throw new AppError('Job listing not found', 404, 'JOB_NOT_FOUND');
  }
  if (job.salaryVisible === false) {
    return { ...job, salaryMin: null, salaryMax: null, salaryCurrency: null, salaryPeriod: null };
  }
  return job;
}

/**
 * Atomically increments applyClickCount on a published job and, when authenticated,
 * records truthful tracking status (`APPLICATION_LINK_OPENED` for external links).
 */
export async function recordJobApplyClick(slug, userId = null) {
  const now = new Date();
  const updated = await Job.findOneAndUpdate(
    {
      slug: slug.toLowerCase(),
      isDeleted: false,
      publicationStatus: 'PUBLISHED',
      verificationStatus: 'VERIFIED',
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }]
    },
    { $inc: { applyClickCount: 1 } },
    { new: true }
  )
    .select('_id slug employerId applyMode applyClickCount')
    .lean();

  if (!updated) {
    throw new AppError('Job listing not found', 404, 'JOB_NOT_FOUND');
  }

  let applicationStatus = null;
  if (userId) {
    const existing = await JobApplication.findOne({ userId, jobId: updated._id, isDeleted: false });
    if (existing && existing.status !== 'APPLICATION_LINK_OPENED' && existing.status !== 'WITHDRAWN') {
      applicationStatus = existing.status;
    } else {
      const saved = await JobApplication.findOneAndUpdate(
        { userId, jobId: updated._id },
        {
          $set: {
            employerId: updated.employerId,
            applyMode: updated.applyMode,
            status: 'APPLICATION_LINK_OPENED',
            lastActionAt: now,
            isDeleted: false
          },
          $setOnInsert: {
            appliedAt: now
          }
        },
        { upsert: true, new: true }
      ).lean();
      applicationStatus = saved.status;
    }
  }

  return { slug: updated.slug, applyClickCount: updated.applyClickCount, applicationStatus };
}

/**
 * Submits a real internal application for an INTERNAL-mode published job inside a transaction.
 * Enforces CANDIDATE role and duplicate-application protection (409 ALREADY_APPLIED).
 */
export async function applyInternalJob(slug, actor, input = {}, context = {}) {
  if (actor.roleCode !== ROLES.CANDIDATE) {
    throw new AppError(
      'Only authenticated Candidate accounts can submit internal applications',
      403,
      'CANDIDATE_ONLY'
    );
  }

  const now = new Date();
  const job = await Job.findOne({
    slug: slug.toLowerCase(),
    isDeleted: false,
    publicationStatus: 'PUBLISHED',
    verificationStatus: 'VERIFIED',
    $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }]
  })
    .select('_id slug title employerId applyMode screeningQuestions')
    .lean();

  if (!job) {
    throw new AppError('Job listing not found', 404, 'JOB_NOT_FOUND');
  }
  if (job.applyMode !== 'INTERNAL') {
    throw new AppError(
      'This job accepts applications via its external application URL',
      400,
      'EXTERNAL_APPLY_ONLY'
    );
  }

  const screeningAnswers = buildValidatedScreeningAnswers(
    job.screeningQuestions || [],
    input.screeningAnswers || []
  );

  const dbSession = await mongoose.startSession();
  let application;

  try {
    await dbSession.withTransaction(async () => {
      const existing = await JobApplication.findOne({
        userId: actor.id,
        jobId: job._id,
        isDeleted: false
      }).session(dbSession);

      if (existing && existing.applyMode === 'INTERNAL' && existing.status !== 'WITHDRAWN') {
        throw new AppError('You have already applied to this job', 409, 'ALREADY_APPLIED');
      }

      const historyEntry = {
        status: 'SUBMITTED',
        actorId: actor.id,
        actorRole: actor.roleCode,
        note: 'Candidate submitted application',
        at: now
      };

      const saved = await JobApplication.findOneAndUpdate(
        { userId: actor.id, jobId: job._id },
        {
          $set: {
            employerId: job.employerId,
            applyMode: 'INTERNAL',
            status: 'SUBMITTED',
            coverNote: input.coverNote ?? null,
            screeningAnswers,
            appliedAt: now,
            lastActionAt: now,
            isDeleted: false
          },
          $push: {
            statusHistory: historyEntry
          }
        },
        { upsert: true, new: true, session: dbSession }
      ).lean();

      await Job.updateOne(
        { _id: job._id },
        { $inc: { applyClickCount: 1 } },
        { session: dbSession }
      );

      await createAuditLog({
        actorId: actor.id,
        actorRole: actor.roleCode,
        action: 'PRIVATE_JOB_APPLICATION_SUBMITTED',
        resourceType: 'JobApplication',
        resourceId: saved._id.toString(),
        metadata: { jobId: job._id.toString(), slug: job.slug },
        ipAddress: context.ipAddress ?? null,
        userAgent: context.userAgent ?? null,
        session: dbSession
      });

      application = saved;
    });
  } finally {
    await dbSession.endSession();
  }

  return application;
}

/**
 * Lists the authenticated user's own job applications & external link tracking records.
 * Excludes employer-only internal review notes.
 */
export async function listMyApplications(userId, filters = {}) {
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(filters.limit) || 20));
  const skip = (page - 1) * limit;

  const query = { userId, isDeleted: false };
  const [items, total] = await Promise.all([
    JobApplication.find(query)
      .select('-employerNote -reviewedBy -statusHistory')
      .populate(
        'jobId',
        'title slug companyName countryCode employmentType workMode publicationStatus applyMode externalApplyUrl expiresAt'
      )
      .sort({ lastActionAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    JobApplication.countDocuments(query)
  ]);

  return {
    items,
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
  };
}

/**
 * Lists INTERNAL applicants across the authenticated Employer's jobs (or a single owned job).
 * Strictly enforces Employer ownership and never exposes password hashes or secrets.
 */
export async function listEmployerApplicants(userId, filters = {}) {
  const employer = await Employer.findOne({ userId, isDeleted: false }).lean();
  if (!employer) {
    return { items: [], meta: { page: 1, limit: 20, total: 0, totalPages: 1 } };
  }

  let targetJobIds = [];
  if (filters.jobId) {
    const job = await Job.findOne({ _id: filters.jobId, isDeleted: false })
      .select('_id employerId')
      .lean();
    if (!job) {
      throw new AppError('Job not found', 404, 'JOB_NOT_FOUND');
    }
    if (job.employerId.toString() !== employer._id.toString()) {
      throw new AppError('You do not own this job listing', 403, 'FORBIDDEN');
    }
    targetJobIds = [job._id];
  } else {
    const ownJobs = await Job.find({ employerId: employer._id, isDeleted: false })
      .select('_id')
      .lean();
    targetJobIds = ownJobs.map((j) => j._id);
  }

  if (targetJobIds.length === 0) {
    return { items: [], meta: { page: 1, limit: 20, total: 0, totalPages: 1 } };
  }

  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(filters.limit) || 20));
  const skip = (page - 1) * limit;

  const query = {
    jobId: { $in: targetJobIds },
    applyMode: 'INTERNAL',
    isDeleted: false
  };
  if (filters.status) {
    query.status = filters.status;
  }

  const [apps, total] = await Promise.all([
    JobApplication.find(query)
      .populate('jobId', 'title slug countryCode employmentType workMode publicationStatus')
      .populate('userId', 'fullName email countryCode isEmailVerified')
      .sort({ appliedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    JobApplication.countDocuments(query)
  ]);

  const userIds = apps.map((a) => a.userId?._id).filter(Boolean);
  const profiles =
    userIds.length > 0
      ? await JobSeekerProfile.find({ userId: { $in: userIds } })
          .select('userId qualifications experienceYears preferredCountries skillIds')
          .populate('skillIds', 'name')
          .lean()
      : [];
  const profileMap = new Map(profiles.map((p) => [p.userId.toString(), p]));

  const items = apps.map((app) => ({
    ...app,
    candidateProfile: app.userId?._id ? profileMap.get(app.userId._id.toString()) || null : null
  }));

  return {
    items,
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
  };
}

/**
 * Returns full safe applicant details for an Employer-owned job application.
 */
export async function getEmployerApplicantDetail(userId, applicationId) {
  const employer = await Employer.findOne({ userId, isDeleted: false }).lean();
  if (!employer) {
    throw new AppError('Employer profile not found', 404, 'EMPLOYER_PROFILE_REQUIRED');
  }

  const app = await JobApplication.findOne({
    _id: applicationId,
    applyMode: 'INTERNAL',
    isDeleted: false
  })
    .populate('jobId', 'title slug employerId countryCode employmentType workMode')
    .populate('userId', 'fullName email countryCode isEmailVerified')
    .lean();

  if (!app || !app.jobId) {
    throw new AppError('Application not found', 404, 'APPLICATION_NOT_FOUND');
  }

  if (app.jobId.employerId.toString() !== employer._id.toString()) {
    throw new AppError('You do not own this application', 403, 'FORBIDDEN');
  }

  const candidateProfile = app.userId?._id
    ? await JobSeekerProfile.findOne({ userId: app.userId._id })
        .select('qualifications experienceYears preferredCountries skillIds')
        .populate('skillIds', 'name')
        .lean()
    : null;

  return {
    application: {
      ...app,
      candidateProfile
    }
  };
}

/**
 * Updates an INTERNAL application's review status and optional employer-only note.
 * Preserves original `appliedAt` and appends to `statusHistory` + `AuditLog`.
 */
export async function updateEmployerApplicantStatus(
  userId,
  applicationId,
  input,
  context = {}
) {
  const employer = await Employer.findOne({ userId, isDeleted: false }).lean();
  if (!employer) {
    throw new AppError('Employer profile not found', 404, 'EMPLOYER_PROFILE_REQUIRED');
  }

  const app = await JobApplication.findOne({
    _id: applicationId,
    applyMode: 'INTERNAL',
    isDeleted: false
  }).populate('jobId', 'employerId title slug');

  if (!app || !app.jobId) {
    throw new AppError('Application not found', 404, 'APPLICATION_NOT_FOUND');
  }

  if (app.jobId.employerId.toString() !== employer._id.toString()) {
    throw new AppError('You do not own this application', 403, 'FORBIDDEN');
  }

  if (app.status === 'WITHDRAWN' || app.status === 'APPLICATION_LINK_OPENED') {
    throw new AppError(
      `Cannot review application in ${app.status} status`,
      400,
      'INVALID_APPLICATION_STATUS'
    );
  }

  if (typeof input.version === 'number' && app.__v !== input.version) {
    throw new AppError('Application was modified concurrently', 409, 'CONFLICT');
  }

  const now = new Date();
  const beforeSnapshot = { status: app.status };

  app.status = input.status;
  if (input.employerNote !== undefined) {
    app.employerNote = input.employerNote;
  }
  app.reviewedAt = now;
  app.reviewedBy = userId;
  app.lastActionAt = now;
  app.statusHistory.push({
    status: input.status,
    actorId: userId,
    actorRole: ROLES.EMPLOYER,
    note: input.employerNote || '',
    at: now
  });

  await app.save();

  await createAuditLog({
    actorId: userId,
    actorRole: ROLES.EMPLOYER,
    action: 'PRIVATE_JOB_APPLICATION_STATUS_UPDATED',
    resourceType: 'JobApplication',
    resourceId: app._id.toString(),
    beforeSnapshot,
    afterSnapshot: { status: app.status },
    metadata: { jobId: app.jobId._id.toString() },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return app.toObject();
}

/**
 * Retrieves the authenticated user's job seeker profile/preferences.
 */
export async function getSeekerProfile(userId) {
  return JobSeekerProfile.findOne({ userId })
    .populate('skillIds', 'name slug')
    .populate('preferredLocationIds', 'name slug levelKey countryCode')
    .lean();
}

/**
 * Creates or updates the authenticated user's job seeker profile/preferences.
 */
export async function upsertSeekerProfile(userId, input) {
  const uniqueCountries = Array.from(
    new Set((input.preferredCountries || []).map((c) => c.toUpperCase()))
  );
  const hierarchies = await getHierarchiesMap();
  for (const code of uniqueCountries) {
    if (!hierarchies[code]) {
      throw new AppError(`Country ${code} is not configured`, 400, 'COUNTRY_NOT_CONFIGURED');
    }
  }

  if ((input.preferredLocationIds || []).length > 0) {
    const locCount = await Location.countDocuments({
      _id: { $in: input.preferredLocationIds },
      isDeleted: false,
      isActive: true
    });
    if (locCount !== input.preferredLocationIds.length) {
      throw new AppError('One or more preferred locations are invalid', 400, 'INVALID_LOCATIONS');
    }
  }

  const saved = await JobSeekerProfile.findOneAndUpdate(
    { userId },
    {
      $set: {
        skillIds: input.skillIds || [],
        qualifications: input.qualifications ?? null,
        experienceYears: input.experienceYears ?? null,
        preferredCountries: uniqueCountries,
        preferredLocationIds: input.preferredLocationIds || [],
        preferredEmploymentTypes: input.preferredEmploymentTypes || [],
        preferredWorkModes: input.preferredWorkModes || []
      }
    },
    { upsert: true, new: true }
  )
    .populate('skillIds', 'name slug')
    .populate('preferredLocationIds', 'name slug levelKey countryCode')
    .lean();

  return saved;
}

/**
 * Deterministic job recommendations based on the authenticated user's profile preferences.
 * Only PUBLISHED, VERIFIED, non-deleted, non-expired jobs are considered.
 */
export async function getRecommendedJobs(userId, filters = {}) {
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(30, Math.max(1, Number(filters.limit) || 12));

  const profile = await JobSeekerProfile.findOne({ userId })
    .populate('skillIds', 'name')
    .lean();

  const hasProfileData = Boolean(
    profile &&
      ((profile.skillIds && profile.skillIds.length > 0) ||
        (profile.qualifications && profile.qualifications.trim().length > 0) ||
        (profile.experienceYears !== null && profile.experienceYears !== undefined) ||
        (profile.preferredCountries && profile.preferredCountries.length > 0) ||
        (profile.preferredLocationIds && profile.preferredLocationIds.length > 0) ||
        (profile.preferredEmploymentTypes && profile.preferredEmploymentTypes.length > 0) ||
        (profile.preferredWorkModes && profile.preferredWorkModes.length > 0))
  );

  if (!hasProfileData) {
    return {
      profileComplete: false,
      items: [],
      meta: { page, limit, total: 0, totalPages: 1 }
    };
  }

  const now = new Date();
  const candidates = await Job.find({
    isDeleted: false,
    publicationStatus: 'PUBLISHED',
    verificationStatus: 'VERIFIED',
    $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }]
  })
    .populate('locationIds', 'name slug levelKey levelDepth countryCode ancestorIds')
    .populate('categoryId', 'name slug')
    .populate('skillIds', 'name slug')
    .sort({ publishedAt: -1, createdAt: -1 })
    .limit(250)
    .lean();

  const prefSkillSet = new Set((profile.skillIds || []).map((s) => s._id.toString()));
  const prefCountries = new Set((profile.preferredCountries || []).map((c) => c.toUpperCase()));
  const prefLocSet = new Set((profile.preferredLocationIds || []).map((id) => id.toString()));
  const prefTypes = new Set(profile.preferredEmploymentTypes || []);
  const prefModes = new Set(profile.preferredWorkModes || []);
  const qualTokens = (profile.qualifications || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2);

  const scored = [];
  for (const job of candidates) {
    let score = 0;
    const reasons = [];

    const matchedSkills = (job.skillIds || []).filter((s) => prefSkillSet.has(s._id.toString()));
    if (matchedSkills.length > 0) {
      score += matchedSkills.length * 30;
      reasons.push(`Matching skills: ${matchedSkills.map((s) => s.name).join(', ')}`);
    }

    if (prefCountries.has(job.countryCode)) {
      score += 20;
      reasons.push(`Preferred country (${job.countryCode})`);
    }

    if (prefLocSet.size > 0 && Array.isArray(job.locationIds)) {
      const locMatched = job.locationIds.some(
        (loc) =>
          prefLocSet.has(loc._id.toString()) ||
          (Array.isArray(loc.ancestorIds) && loc.ancestorIds.some((aid) => prefLocSet.has(aid.toString())))
      );
      if (locMatched) {
        score += 25;
        reasons.push('Matches preferred location');
      }
    }

    if (prefTypes.has(job.employmentType)) {
      score += 15;
      reasons.push(`Employment type: ${job.employmentType.replace('_', ' ')}`);
    }

    if (prefModes.has(job.workMode)) {
      score += 15;
      reasons.push(`Work mode: ${job.workMode}`);
    }

    if (profile.experienceYears !== null && profile.experienceYears !== undefined) {
      const exp = profile.experienceYears;
      const minOk = exp >= (job.experienceMinYears ?? 0);
      const maxOk = job.experienceMaxYears === null || job.experienceMaxYears === undefined || exp <= job.experienceMaxYears;
      if (minOk && maxOk) {
        score += 15;
        reasons.push(`Fits ${exp} yrs experience`);
      }
    }

    if (qualTokens.length > 0) {
      const jobText = `${job.title || ''} ${stripHtmlToText(job.qualifications)} ${stripHtmlToText(job.requirements)}`.toLowerCase();
      if (qualTokens.some((tok) => jobText.includes(tok))) {
        score += 10;
        reasons.push('Matches qualification keywords');
      }
    }

    if (score > 0) {
      scored.push({ job, matchScore: score, matchReasons: reasons });
    }
  }

  scored.sort((a, b) => b.matchScore - a.matchScore);
  const total = scored.length;
  const skip = (page - 1) * limit;
  const items = scored.slice(skip, skip + limit);

  return {
    profileComplete: true,
    items,
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
  };
}

/**
 * Owner / Admin management listing with status counts & delegated scope enforcement.
 */
export async function listAdminJobs(filters = {}, actor) {
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const skip = (page - 1) * limit;

  const baseMatch = { isDeleted: false };
  if (actor.roleCode === ROLES.ADMIN) {
    const allowedCountries = actor.delegatedScope?.countries || [];
    if (filters.countryCode) {
      assertPrivateJobScope(actor, filters.countryCode);
      baseMatch.countryCode = filters.countryCode.toUpperCase();
    } else if (allowedCountries.length > 0) {
      baseMatch.countryCode = { $in: allowedCountries };
    }
  } else if (filters.countryCode) {
    baseMatch.countryCode = filters.countryCode.toUpperCase();
  }

  const listQuery = { ...baseMatch };
  if (filters.publicationStatus) {
    listQuery.publicationStatus = filters.publicationStatus;
  }
  if (filters.verificationStatus) {
    listQuery.verificationStatus = filters.verificationStatus;
  }
  if (filters.q) {
    const escaped = filters.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    listQuery.$or = [
      { title: { $regex: escaped, $options: 'i' } },
      { companyName: { $regex: escaped, $options: 'i' } }
    ];
  }

  const [items, total, countsAgg] = await Promise.all([
    Job.find(listQuery)
      .populate('locationIds', 'name levelKey countryCode')
      .populate('categoryId', 'name')
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Job.countDocuments(listQuery),
    Job.aggregate([
      { $match: baseMatch },
      { $group: { _id: '$publicationStatus', count: { $sum: 1 } } }
    ])
  ]);

  const statusCounts = Object.fromEntries(JOB_PUBLICATION_STATUSES.map((s) => [s, 0]));
  for (const row of countsAgg) {
    statusCounts[row._id] = row.count;
  }

  return {
    items,
    statusCounts,
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
  };
}

/**
 * Full Owner/Admin job verification details including employer profile, safe account status,
 * complete location hierarchy, verification history, and authorized audit logs.
 * Never exposes password hashes, tokens, or private session data.
 */
export async function getAdminJobDetail(jobId, actor) {
  const job = await Job.findOne({ _id: jobId, isDeleted: false })
    .populate({
      path: 'locationIds',
      select: 'name slug levelKey levelDepth countryCode ancestorIds',
      populate: { path: 'ancestorIds', select: 'name levelKey countryCode' }
    })
    .populate('categoryId', 'name slug')
    .populate('skillIds', 'name slug')
    .populate('verifiedBy', 'fullName roleCode')
    .populate('createdBy', 'fullName roleCode')
    .populate('updatedBy', 'fullName roleCode')
    .populate('auditHistory.actorId', 'fullName roleCode')
    .populate({
      path: 'employerId',
      select:
        'companyName slug description website industryCategoryId companySize countryCode locationId logoUrl contactEmail contactPhone verificationStatus verifiedAt createdAt updatedAt userId',
      populate: [
        { path: 'industryCategoryId', select: 'name slug' },
        { path: 'locationId', select: 'name levelKey countryCode' },
        { path: 'userId', select: 'fullName email status isEmailVerified' }
      ]
    })
    .lean();

  if (!job) {
    throw new AppError('Job not found', 404, 'JOB_NOT_FOUND');
  }

  assertPrivateJobScope(actor, job.countryCode);

  const canReadAudit =
    actor.roleCode === ROLES.OWNER ||
    (Array.isArray(actor.delegatedPermissions) && actor.delegatedPermissions.includes('audit:read'));

  let auditLogs = [];
  if (canReadAudit) {
    auditLogs = await AuditLog.find({
      resourceType: 'Job',
      resourceId: job._id.toString()
    })
      .select('actorRole action status beforeSnapshot afterSnapshot metadata createdAt')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
  }

  return {
    job,
    auditLogs,
    canReadAudit
  };
}

/**
 * Owner / Admin moderation & publishing state transitions for Private Jobs.
 * - APPROVE, REJECT, VERIFY_SOURCE: OWNER or ADMIN with `jobs:moderate` + scope
 * - PUBLISH, UNPUBLISH: strictly OWNER only
 * - ARCHIVE: OWNER or ADMIN with `jobs:delete` + scope
 */
export async function transitionAdminJob(jobId, input, actor, context = {}) {
  const job = await Job.findOne({ _id: jobId, isDeleted: false });
  if (!job) {
    throw new AppError('Job not found', 404, 'JOB_NOT_FOUND');
  }

  assertPrivateJobScope(actor, job.countryCode);

  const now = new Date();
  const before = {
    publicationStatus: job.publicationStatus,
    verificationStatus: job.verificationStatus
  };

  if (input.action === 'VERIFY_SOURCE') {
    job.verificationStatus = 'VERIFIED';
    job.verifiedAt = now;
    job.verifiedBy = actor.id;
  } else if (input.action === 'APPROVE') {
    if (!['PENDING_REVIEW', 'DRAFT', 'REJECTED'].includes(job.publicationStatus)) {
      throw new AppError('Job cannot be approved from current status', 400, 'INVALID_TRANSITION');
    }
    if (Array.isArray(job.screeningQuestions) && job.screeningQuestions.length > 0) {
      prepareScreeningQuestions(job.screeningQuestions, job.applyMode);
    }
    job.publicationStatus = 'APPROVED';
    job.rejectionReason = null;
  } else if (input.action === 'REJECT') {
    job.publicationStatus = 'REJECTED';
    job.verificationStatus = 'REJECTED';
    job.rejectionReason = input.note || 'Rejected during review';
    job.publishedAt = null;
  } else if (input.action === 'PUBLISH') {
    if (actor.roleCode !== ROLES.OWNER) {
      throw new AppError('Only Owner has final publishing authority', 403, 'OWNER_PUBLISH_ONLY');
    }
    await assertPortalPublishingAllowed('PRIVATE');
    if (job.verificationStatus !== 'VERIFIED' || !['APPROVED', 'PUBLISHED'].includes(job.publicationStatus)) {
      throw new AppError(
        'Job must be VERIFIED and APPROVED before publishing',
        400,
        'MUST_BE_VERIFIED_AND_APPROVED'
      );
    }
    if (Array.isArray(job.screeningQuestions) && job.screeningQuestions.length > 0) {
      prepareScreeningQuestions(job.screeningQuestions, job.applyMode);
    }
    if (job.expiresAt && job.expiresAt <= now) {
      throw new AppError('Cannot publish an expired job listing', 400, 'CANNOT_PUBLISH_EXPIRED');
    }
    job.publicationStatus = 'PUBLISHED';
    job.publishedAt = now;
  } else if (input.action === 'UNPUBLISH') {
    if (actor.roleCode !== ROLES.OWNER) {
      throw new AppError('Only Owner can unpublish a job', 403, 'OWNER_PUBLISH_ONLY');
    }
    job.publicationStatus = 'APPROVED';
    job.publishedAt = null;
  } else if (input.action === 'ARCHIVE') {
    job.publicationStatus = 'ARCHIVED';
  }

  job.updatedBy = actor.id;
  job.auditHistory.push({
    action: input.action,
    actorId: actor.id,
    actorRole: actor.roleCode,
    note: input.note || input.action,
    at: now
  });

  await job.save();

  if (job.publicationStatus === 'PUBLISHED' && job.verificationStatus === 'VERIFIED') {
    void notifyMatchingSubscribers({
      portalCode: 'PRIVATE',
      targetType: 'JOB',
      targetId: job._id,
      title: job.title,
      countryCode: job.countryCode,
      categoryId: job.categoryId ?? null,
      locationId: job.locationId ?? null,
      actionRoute: `/jobs/${job.slug}`
    }).catch(() => {});
  }

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: `PRIVATE_JOB_${input.action}`,
    resourceType: 'Job',
    resourceId: job._id.toString(),
    beforeSnapshot: before,
    afterSnapshot: {
      publicationStatus: job.publicationStatus,
      verificationStatus: job.verificationStatus
    },
    metadata: { countryCode: job.countryCode },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return job.toObject();
}

/**
 * Public autocomplete suggestions for Private Jobs What/Where inputs.
 * Queries published jobs, active skills, configured countries, and active locations.
 *
 * @param {{ type: 'what' | 'where', q: string }} params
 * @returns {Promise<Array<{ label: string, value: string, kind: string }>>}
 */
export async function autocompleteJobs({ type = 'what', q = '' }) {
  const term = String(q || '').trim();
  const now = new Date();
  const suggestions = [];
  const seen = new Set();

  const pushUnique = (label, value, kind) => {
    const key = `${kind}:${value.toLowerCase()}`;
    if (!value || seen.has(key) || suggestions.length >= 8) return;
    seen.add(key);
    suggestions.push({ label, value, kind });
  };

  if (type === 'where') {
    const lower = term.toLowerCase();
    if (!term || 'remote'.includes(lower)) {
      pushUnique('Remote', 'Remote', 'remote');
    }
    const hierarchies = await getHierarchiesMap();
    for (const [code, h] of Object.entries(hierarchies)) {
      const name = h.countryName || code;
      if (!term || name.toLowerCase().includes(lower) || code.toLowerCase().includes(lower)) {
        pushUnique(`${name} (${code})`, name, 'country');
      }
    }
    if (term.length >= 1) {
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const [locs, cityJobs] = await Promise.all([
        Location.find({ isDeleted: false, isActive: true, name: { $regex: escaped, $options: 'i' } })
          .select('name countryCode levelKey')
          .limit(6)
          .lean(),
        Job.find({
          isDeleted: false,
          publicationStatus: 'PUBLISHED',
          verificationStatus: 'VERIFIED',
          $and: [
            { $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] },
            { $or: [{ city: { $regex: escaped, $options: 'i' } }, { stateRegion: { $regex: escaped, $options: 'i' } }] }
          ]
        })
          .select('city stateRegion countryCode')
          .limit(6)
          .lean()
      ]);
      for (const loc of locs) {
        pushUnique(`${loc.name} (${loc.countryCode})`, loc.name, 'location');
      }
      for (const j of cityJobs) {
        if (j.city && j.city.toLowerCase().includes(lower)) {
          pushUnique(`${j.city}${j.stateRegion ? ', ' + j.stateRegion : ''} (${j.countryCode})`, j.city, 'city');
        } else if (j.stateRegion && j.stateRegion.toLowerCase().includes(lower)) {
          pushUnique(`${j.stateRegion} (${j.countryCode})`, j.stateRegion, 'city');
        }
      }
    }
    return suggestions;
  }

  const baseJobFilter = {
    isDeleted: false,
    publicationStatus: 'PUBLISHED',
    verificationStatus: 'VERIFIED',
    $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }]
  };

  if (!term) {
    const [recentJobs, topSkills] = await Promise.all([
      Job.find(baseJobFilter).select('title companyName').sort({ publishedAt: -1 }).limit(4).lean(),
      Skill.find({ isDeleted: false, isActive: true }).select('name').limit(4).lean()
    ]);
    for (const j of recentJobs) {
      pushUnique(j.title, j.title, 'title');
    }
    for (const s of topSkills) {
      pushUnique(s.name, s.name, 'skill');
    }
    return suggestions;
  }

  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const [matchedJobs, matchedSkills] = await Promise.all([
    Job.find({
      ...baseJobFilter,
      $and: [
        { $or: [{ title: { $regex: escaped, $options: 'i' } }, { companyName: { $regex: escaped, $options: 'i' } }] }
      ]
    })
      .select('title companyName')
      .limit(8)
      .lean(),
    Skill.find({ isDeleted: false, isActive: true, name: { $regex: escaped, $options: 'i' } })
      .select('name')
      .limit(5)
      .lean()
  ]);

  for (const s of matchedSkills) {
    pushUnique(s.name, s.name, 'skill');
  }
  for (const j of matchedJobs) {
    if (j.title.toLowerCase().includes(term.toLowerCase())) {
      pushUnique(j.title, j.title, 'title');
    }
    if (j.companyName.toLowerCase().includes(term.toLowerCase())) {
      pushUnique(j.companyName, j.companyName, 'company');
    }
  }
  return suggestions;
}

/**
 * Likes a published Private Job for the authenticated user (idempotent, duplicate-safe).
 */
export async function likePrivateJob(userId, jobId) {
  const now = new Date();
  const job = await Job.findOne({
    _id: jobId,
    isDeleted: false,
    publicationStatus: 'PUBLISHED',
    verificationStatus: 'VERIFIED',
    $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }]
  })
    .select('_id')
    .lean();

  if (!job) {
    throw new AppError('Published job not found', 404, 'JOB_NOT_FOUND');
  }

  await LikedJob.findOneAndUpdate(
    { userId, jobId: job._id },
    { $set: { isDeleted: false, deletedAt: null, likedAt: now } },
    { upsert: true, new: true }
  );

  return { liked: true, jobId: job._id.toString() };
}

/**
 * Unlikes a Private Job for the authenticated user.
 */
export async function unlikePrivateJob(userId, jobId) {
  await LikedJob.findOneAndUpdate(
    { userId, jobId, isDeleted: false },
    { $set: { isDeleted: true, deletedAt: new Date() } }
  );
  return { liked: false, jobId };
}

/**
 * Lists all liked Private Jobs for the authenticated user.
 */
export async function listMyLikedJobs(userId, page = 1, limit = 20) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 20));
  const skip = (safePage - 1) * safeLimit;

  const [rows, total] = await Promise.all([
    LikedJob.find({ userId, isDeleted: false })
      .populate({
        path: 'jobId',
        populate: [
          { path: 'locationIds', select: 'name levelKey countryCode' },
          { path: 'skillIds', select: 'name slug' }
        ]
      })
      .sort({ likedAt: -1 })
      .skip(skip)
      .limit(safeLimit)
      .lean(),
    LikedJob.countDocuments({ userId, isDeleted: false })
  ]);

  const items = rows
    .filter((r) => r.jobId && !r.jobId.isDeleted && r.jobId.publicationStatus === 'PUBLISHED')
    .map((r) => {
      const job =
        r.jobId.salaryVisible === false
          ? { ...r.jobId, salaryMin: null, salaryMax: null, salaryCurrency: null, salaryPeriod: null }
          : r.jobId;
      return {
        _id: r._id.toString(),
        likedAt: r.likedAt,
        job
      };
    });

  return {
    items,
    likedJobIds: items.map((i) => i.job._id.toString()),
    meta: { page: safePage, limit: safeLimit, total, totalPages: Math.max(1, Math.ceil(total / safeLimit)) }
  };
}

/**
 * Lists Employer profiles for Owner / authorized Admin verification queue.
 */
export async function listAdminEmployers(filters = {}, actor) {
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(filters.limit) || 20));
  const skip = (page - 1) * limit;

  const match = { isDeleted: false };
  if (actor.roleCode === ROLES.ADMIN) {
    const allowedCountries = actor.delegatedScope?.countries || [];
    if (allowedCountries.length > 0) {
      match.countryCode = { $in: allowedCountries };
    }
  }
  if (filters.verificationStatus) {
    match.verificationStatus = filters.verificationStatus;
  }
  if (filters.q) {
    const escaped = filters.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    match.$or = [
      { companyName: { $regex: escaped, $options: 'i' } },
      { contactEmail: { $regex: escaped, $options: 'i' } }
    ];
  }

  const [items, total] = await Promise.all([
    Employer.find(match)
      .populate('userId', 'fullName email status countryCode createdAt')
      .populate('verifiedBy', 'fullName roleCode')
      .populate('industryCategoryId', 'name slug')
      .populate('locationId', 'name levelKey countryCode')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Employer.countDocuments(match)
  ]);

  return {
    items,
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
  };
}

/**
 * Verifies, rejects, or requests more info on an Employer profile (Owner or scoped Admin with jobs:moderate).
 */
export async function verifyAdminEmployer(employerId, input, actor, context = {}) {
  const employer = await Employer.findOne({ _id: employerId, isDeleted: false });
  if (!employer) {
    throw new AppError('Employer profile not found', 404, 'EMPLOYER_NOT_FOUND');
  }

  assertPrivateJobScope(actor, employer.countryCode);

  const now = new Date();
  const before = {
    verificationStatus: employer.verificationStatus,
    verificationNote: employer.verificationNote ?? null
  };

  let notificationType = 'EMPLOYER_VERIFIED';
  let notificationTitle = 'Employer profile verified';
  let notificationMessage = `Your employer profile (${employer.companyName}) has been verified.`;

  if (input.action === 'APPROVE') {
    employer.verificationStatus = 'VERIFIED';
    employer.verifiedAt = now;
    employer.verifiedBy = actor.id;
    employer.verificationNote = input.note || null;
  } else if (input.action === 'REJECT') {
    employer.verificationStatus = 'REJECTED';
    employer.rejectedAt = now;
    employer.verifiedBy = actor.id;
    employer.verificationNote = input.note || 'Rejected during verification review';
    notificationType = 'EMPLOYER_REJECTED';
    notificationTitle = 'Employer verification rejected';
    notificationMessage = `Your employer profile (${employer.companyName}) was rejected: ${employer.verificationNote}`;
  } else {
    employer.verificationStatus = 'MORE_INFO_REQUIRED';
    employer.moreInfoRequestedAt = now;
    employer.verifiedBy = actor.id;
    employer.verificationNote = input.note || 'Additional company details requested';
    notificationType = 'EMPLOYER_INFO_REQUESTED';
    notificationTitle = 'More information requested for Employer verification';
    notificationMessage = `Reviewer requested more information for ${employer.companyName}: ${employer.verificationNote}`;
  }

  await employer.save();

  await createUserNotification({
    userId: employer.userId.toString(),
    roleScope: 'EMPLOYER',
    type: notificationType,
    title: notificationTitle,
    message: notificationMessage,
    actionRoute: '/employer/jobs',
    resourceType: 'Employer',
    resourceId: employer._id.toString(),
    actorId: actor.id
  });

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: `EMPLOYER_${input.action}`,
    resourceType: 'Employer',
    resourceId: employer._id.toString(),
    beforeSnapshot: before,
    afterSnapshot: {
      verificationStatus: employer.verificationStatus,
      verificationNote: employer.verificationNote
    },
    metadata: { countryCode: employer.countryCode },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return employer.toObject();
}

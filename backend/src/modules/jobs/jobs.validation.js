import { z } from 'zod';
import {
  JOB_EMPLOYMENT_TYPES,
  JOB_PUBLICATION_STATUSES,
  JOB_VERIFICATION_STATUSES,
  JOB_WORK_MODES
} from '../../models/job.model.js';
import { stripHtmlToText } from '../../utils/htmlSanitizer.js';

const httpUrlSchema = z
  .string()
  .trim()
  .max(1000)
  .refine((val) => {
    try {
      const parsed = new URL(val);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }, 'URL must be a valid http:// or https:// address');

const optionalHttpUrlSchema = httpUrlSchema.nullable().optional();
const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ID format');
const countryCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/, 'Country code must be 2 uppercase letters');

const employmentTypeEnum = z.enum(/** @type {[string, ...string[]]} */ ([...JOB_EMPLOYMENT_TYPES]));
const workModeEnum = z.enum(/** @type {[string, ...string[]]} */ ([...JOB_WORK_MODES]));
const pubStatusEnum = z.enum(/** @type {[string, ...string[]]} */ ([...JOB_PUBLICATION_STATUSES]));
const verStatusEnum = z.enum(/** @type {[string, ...string[]]} */ ([...JOB_VERIFICATION_STATUSES]));

export const jobIdParamSchema = z.object({ id: objectIdSchema });
export const jobSlugParamSchema = z.object({
  slug: z.string().trim().toLowerCase().min(1).max(240)
});

export const upsertEmployerProfileSchema = z.object({
  companyName: z.string().trim().min(2).max(160),
  description: z.string().trim().max(3000).default(''),
  website: optionalHttpUrlSchema,
  industryCategoryId: objectIdSchema.nullable().optional(),
  companySize: z
    .enum(['1-10', '11-50', '51-200', '201-500', '501-1000', '1000+'])
    .nullable()
    .optional(),
  countryCode: countryCodeSchema,
  locationId: objectIdSchema.nullable().optional(),
  logoUrl: optionalHttpUrlSchema,
  contactEmail: z.email('Valid contact email required').trim().toLowerCase().max(254).nullable().optional(),
  contactPhone: z.string().trim().max(30).nullable().optional(),
  version: z.number().int().min(0).optional()
});

const jobFieldsSchema = z.object({
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().min(20).max(25000),
  responsibilities: z.string().trim().max(15000).nullable().optional(),
  requirements: z.string().trim().max(15000).nullable().optional(),
  qualifications: z.string().trim().max(5000).nullable().optional(),
  additionalInfo: z.string().trim().max(15000).nullable().optional(),
  employmentType: employmentTypeEnum,
  workMode: workModeEnum,
  experienceMinYears: z.coerce.number().min(0).max(60).default(0),
  experienceMaxYears: z.coerce.number().min(0).max(60).nullable().optional(),
  salaryMin: z.coerce.number().min(0).nullable().optional(),
  salaryMax: z.coerce.number().min(0).nullable().optional(),
  salaryCurrency: z.string().trim().toUpperCase().max(10).nullable().optional(),
  skillIds: z.array(objectIdSchema).max(30).default([]),
  categoryId: objectIdSchema.nullable().optional(),
  countryCode: countryCodeSchema,
  locationIds: z.array(objectIdSchema).max(20).default([]),
  applyMode: z.enum(['EXTERNAL', 'INTERNAL']).default('EXTERNAL'),
  externalApplyUrl: optionalHttpUrlSchema,
  sourceName: z.string().trim().max(160).nullable().optional(),
  sourceUrl: optionalHttpUrlSchema,
  expiresAt: z.coerce.date().nullable().optional(),
  submitForReview: z.boolean().default(false)
});

function validateJobRanges(data, ctx) {
  if (
    data.experienceMaxYears !== null &&
    data.experienceMaxYears !== undefined &&
    data.experienceMinYears !== undefined &&
    data.experienceMaxYears < data.experienceMinYears
  ) {
    ctx.addIssue({
      code: 'custom',
      path: ['experienceMaxYears'],
      message: 'experienceMaxYears must be >= experienceMinYears'
    });
  }
  if (
    data.salaryMax !== null &&
    data.salaryMax !== undefined &&
    data.salaryMin !== null &&
    data.salaryMin !== undefined &&
    data.salaryMax < data.salaryMin
  ) {
    ctx.addIssue({
      code: 'custom',
      path: ['salaryMax'],
      message: 'salaryMax must be >= salaryMin'
    });
  }
  if (data.applyMode === 'EXTERNAL' && !data.externalApplyUrl) {
    ctx.addIssue({
      code: 'custom',
      path: ['externalApplyUrl'],
      message: 'externalApplyUrl is required when applyMode is EXTERNAL'
    });
  }
  if (data.description !== undefined && stripHtmlToText(data.description).length < 20) {
    ctx.addIssue({
      code: 'custom',
      path: ['description'],
      message: 'Job description must contain at least 20 characters of readable text'
    });
  }
}

export const createEmployerJobSchema = jobFieldsSchema.superRefine(validateJobRanges);

export const updateEmployerJobSchema = jobFieldsSchema
  .partial()
  .extend({
    experienceMinYears: z.coerce.number().min(0).max(60).optional(),
    skillIds: z.array(objectIdSchema).max(30).optional(),
    locationIds: z.array(objectIdSchema).max(20).optional(),
    applyMode: z.enum(['EXTERNAL', 'INTERNAL']).optional(),
    submitForReview: z.boolean().optional(),
    version: z.number().int().min(0).optional()
  })
  .superRefine((data, ctx) => {
    if (
      data.experienceMaxYears !== null &&
      data.experienceMaxYears !== undefined &&
      data.experienceMinYears !== undefined &&
      data.experienceMaxYears < data.experienceMinYears
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['experienceMaxYears'],
        message: 'experienceMaxYears must be >= experienceMinYears'
      });
    }
    if (
      data.salaryMax !== null &&
      data.salaryMax !== undefined &&
      data.salaryMin !== null &&
      data.salaryMin !== undefined &&
      data.salaryMax < data.salaryMin
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['salaryMax'],
        message: 'salaryMax must be >= salaryMin'
      });
    }
    if (data.description !== undefined && stripHtmlToText(data.description).length < 20) {
      ctx.addIssue({
        code: 'custom',
        path: ['description'],
        message: 'Job description must contain at least 20 characters of readable text'
      });
    }
  });

export const listPublicJobsQuerySchema = z.object({
  countryCode: countryCodeSchema.optional(),
  locationId: objectIdSchema.optional(),
  categoryId: objectIdSchema.optional(),
  skillIds: z.string().trim().max(500).optional(),
  employmentType: employmentTypeEnum.optional(),
  workMode: workModeEnum.optional(),
  experienceYears: z.coerce.number().min(0).max(60).optional(),
  salaryMin: z.coerce.number().min(0).optional(),
  salaryMax: z.coerce.number().min(0).optional(),
  salaryCurrency: z.string().trim().toUpperCase().max(10).optional(),
  employerId: objectIdSchema.optional(),
  publishedAfter: z.coerce.date().optional(),
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12)
});

export const listAdminJobsQuerySchema = z.object({
  countryCode: countryCodeSchema.optional(),
  publicationStatus: pubStatusEnum.optional(),
  verificationStatus: verStatusEnum.optional(),
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});

export const adminJobTransitionSchema = z
  .object({
    action: z.enum(['APPROVE', 'REJECT', 'VERIFY_SOURCE', 'PUBLISH', 'UNPUBLISH', 'ARCHIVE']),
    note: z.string().trim().max(500).optional()
  })
  .superRefine((data, ctx) => {
    if (data.action === 'REJECT' && (!data.note || data.note.trim().length < 5)) {
      ctx.addIssue({
        code: 'custom',
        path: ['note'],
        message: 'A rejection reason (at least 5 characters) is required when rejecting a job'
      });
    }
  });

export const upsertSeekerProfileSchema = z.object({
  skillIds: z.array(objectIdSchema).max(30).default([]),
  qualifications: z.string().trim().max(500).nullable().optional(),
  experienceYears: z.coerce.number().min(0).max(60).nullable().optional(),
  preferredCountries: z.array(countryCodeSchema).max(20).default([]),
  preferredLocationIds: z.array(objectIdSchema).max(20).default([]),
  preferredEmploymentTypes: z.array(employmentTypeEnum).max(4).default([]),
  preferredWorkModes: z.array(workModeEnum).max(3).default([])
});

export const recommendedJobsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(30).default(12)
});

export const internalApplySchema = z.object({
  coverNote: z.string().trim().max(2000).nullable().optional()
});

export const myApplicationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20)
});

export const applicationIdParamSchema = z.object({
  applicationId: objectIdSchema
});

export const listEmployerApplicantsQuerySchema = z.object({
  jobId: objectIdSchema.optional(),
  status: z.enum(['SUBMITTED', 'UNDER_REVIEW', 'SHORTLISTED', 'REJECTED', 'HIRED']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20)
});

export const updateApplicationStatusSchema = z.object({
  status: z.enum(['UNDER_REVIEW', 'SHORTLISTED', 'REJECTED', 'HIRED']),
  employerNote: z.string().trim().max(1000).nullable().optional(),
  version: z.number().int().min(0).optional()
});

/**
 * @fileoverview Zod validation schemas for Phase 4.2 Freelance Project Posting & Discovery.
 */

import { z } from 'zod';
import { CLIENT_TYPES } from '../../models/clientProfile.model.js';
import { FREELANCER_CURRENCIES } from '../../models/freelancerProfile.model.js';
import {
  PROJECT_ESTIMATED_DURATIONS,
  PROJECT_EXPERIENCE_LEVELS,
  PROJECT_LIFECYCLE_STATUSES,
  PROJECT_MODERATION_STATUSES,
  PROJECT_PRICING_TYPES,
  PROJECT_WORK_MODES
} from '../../models/freelanceProject.model.js';

const objectIdRegex = /^[a-fA-F0-9]{24}$/;
const objectIdSchema = z.string().trim().regex(objectIdRegex, 'Invalid ObjectId format');
const countryCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/, 'Invalid 2-letter ISO country code');

/**
 * Validates strictly HTTPS URLs (OD-23). Rejects HTTP, javascript:, data:, file:, etc.
 */
const optionalHttpsUrlSchema = z
  .union([z.string().trim().max(500), z.literal(''), z.null()])
  .optional()
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null || val === '') return null;
    return val;
  })
  .refine(
    (val) => {
      if (val === undefined || val === null) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'URL must be a valid https:// URL' }
  );

export const projectIdParamSchema = z.object({
  id: objectIdSchema
});

export const projectSlugParamSchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9-]{2,179}$/, 'Invalid project slug format')
});

export const upsertClientProfileSchema = z
  .object({
    displayName: z.string().trim().min(2).max(120),
    clientType: z.enum(CLIENT_TYPES).default('INDIVIDUAL'),
    companyName: z
      .union([z.string().trim().max(140), z.literal(''), z.null()])
      .optional()
      .transform((val) => (val === '' ? null : val)),
    countryCode: countryCodeSchema,
    locationId: objectIdSchema.nullable().optional(),
    bio: z.string().trim().max(2000).optional().default(''),
    websiteUrl: optionalHttpsUrlSchema,
    version: z.coerce.number().int().min(0).optional()
  })
  .superRefine((data, ctx) => {
    if (data.clientType === 'COMPANY' && (!data.companyName || data.companyName.trim().length < 2)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['companyName'],
        message: 'Company name is required when clientType is COMPANY'
      });
    }
  });

const projectBaseObject = z.object({
  title: z.string().trim().min(10, 'Title must be at least 10 characters').max(140),
  description: z.string().trim().min(50, 'Description must be at least 50 characters').max(8000),
  requirements: z.string().trim().max(4000).optional().default(''),
  deliverables: z.string().trim().max(2000).optional().default(''),
  categoryId: objectIdSchema,
  skillIds: z.array(objectIdSchema).min(1, 'Select at least 1 skill').max(15),
  pricingType: z.enum(PROJECT_PRICING_TYPES).default('FIXED'),
  budgetMin: z.coerce.number().min(0).max(10000000),
  budgetMax: z.coerce.number().min(0).max(10000000),
  currency: z.enum(FREELANCER_CURRENCIES).default('USD'),
  experienceLevel: z.enum(PROJECT_EXPERIENCE_LEVELS).default('INTERMEDIATE'),
  estimatedDuration: z.enum(PROJECT_ESTIMATED_DURATIONS).default('1_TO_3_MONTHS'),
  deadlineAt: z
    .union([z.string().trim(), z.date(), z.literal(''), z.null()])
    .optional()
    .transform((val) => {
      if (val === undefined) return undefined;
      if (val === null || val === '') return null;
      return val instanceof Date ? val : new Date(val);
    })
    .refine((val) => val === undefined || val === null || !Number.isNaN(val.getTime()), {
      message: 'Invalid deadline date'
    }),
  workMode: z.enum(PROJECT_WORK_MODES).default('REMOTE'),
  countryCode: countryCodeSchema,
  locationId: objectIdSchema.nullable().optional()
});

export const createFreelanceProjectSchema = projectBaseObject
  .extend({
    submitForReview: z.boolean().optional().default(false)
  })
  .superRefine((data, ctx) => {
    if (data.budgetMax < data.budgetMin) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['budgetMax'],
        message: 'Maximum budget must be greater than or equal to minimum budget'
      });
    }
    if (data.deadlineAt && data.deadlineAt.getTime() <= Date.now()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['deadlineAt'],
        message: 'Deadline must be in the future'
      });
    }
  });

export const updateFreelanceProjectSchema = projectBaseObject
  .extend({
    version: z.coerce.number().int().min(0).optional()
  })
  .superRefine((data, ctx) => {
    if (data.budgetMax < data.budgetMin) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['budgetMax'],
        message: 'Maximum budget must be greater than or equal to minimum budget'
      });
    }
  });

export const submitFreelanceProjectSchema = z.object({
  version: z.coerce.number().int().min(0).optional()
});

export const closeFreelanceProjectSchema = z.object({
  reason: z.string().trim().max(500).optional().default(''),
  version: z.coerce.number().int().min(0).optional()
});

export const listClientProjectsQuerySchema = z.object({
  moderationStatus: z.enum(PROJECT_MODERATION_STATUSES).optional(),
  projectStatus: z.enum(PROJECT_LIFECYCLE_STATUSES).optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20)
});

export const listPublicProjectsQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  countryCode: countryCodeSchema.optional(),
  locationId: objectIdSchema.optional(),
  categoryId: objectIdSchema.optional(),
  skillIds: z
    .union([z.string().trim(), z.array(z.string().trim())])
    .optional()
    .transform((val) => {
      if (!val) return [];
      const arr = Array.isArray(val) ? val : val.split(',');
      return arr.map((s) => s.trim()).filter(Boolean);
    })
    .refine((arr) => arr.length <= 10 && arr.every((id) => objectIdRegex.test(id)), {
      message: 'skillIds must contain up to 10 valid ObjectIds'
    }),
  pricingType: z.enum(PROJECT_PRICING_TYPES).optional(),
  experienceLevel: z.enum(PROJECT_EXPERIENCE_LEVELS).optional(),
  workMode: z.enum(PROJECT_WORK_MODES).optional(),
  minBudget: z.coerce.number().min(0).max(10000000).optional(),
  maxBudget: z.coerce.number().min(0).max(10000000).optional(),
  currency: z.enum(FREELANCER_CURRENCIES).optional(),
  sort: z.enum(['newest', 'budget_desc', 'budget_asc', 'deadline_asc']).default('newest'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(30).default(12)
});

export const listAdminProjectsQuerySchema = z.object({
  moderationStatus: z.enum(PROJECT_MODERATION_STATUSES).optional(),
  projectStatus: z.enum(PROJECT_LIFECYCLE_STATUSES).optional(),
  countryCode: countryCodeSchema.optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20)
});

export const moderateFreelanceProjectSchema = z
  .object({
    action: z.enum(['APPROVE', 'REJECT', 'HIDE', 'RESTORE']),
    note: z.string().trim().max(500).optional().default(''),
    version: z.coerce.number().int().min(0).optional()
  })
  .superRefine((data, ctx) => {
    if (data.action === 'REJECT' && (!data.note || data.note.trim().length < 5)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['note'],
        message: 'Rejection reason must be at least 5 characters'
      });
    }
  });

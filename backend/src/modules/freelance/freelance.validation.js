/**
 * @fileoverview Zod validation schemas for Phase 4.1 Freelancer Profiles & Public Directory.
 */

import { z } from 'zod';
import {
  FREELANCER_AVAILABILITY_STATUSES,
  FREELANCER_CURRENCIES,
  FREELANCER_LANGUAGE_PROFICIENCIES,
  FREELANCER_MODERATION_STATUSES,
  FREELANCER_PRICING_MODELS
} from '../../models/freelancerProfile.model.js';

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

export const usernameParamSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9-]{2,39}$/, 'Username must be 3-40 lowercase alphanumeric characters or hyphens')
});

export const profileIdParamSchema = z.object({
  id: objectIdSchema
});

export const upsertFreelancerProfileSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9-]{2,39}$/, 'Username must be 3-40 lowercase alphanumeric characters or hyphens'),
  displayName: z.string().trim().min(2).max(120),
  profilePhotoUrl: optionalHttpsUrlSchema,
  headline: z.string().trim().max(140).optional().default(''),
  bio: z.string().trim().max(4000).optional().default(''),
  countryCode: countryCodeSchema,
  locationId: objectIdSchema.nullable().optional(),
  experienceYears: z.coerce.number().int().min(0).max(60).default(0),
  categoryIds: z.array(objectIdSchema).max(5).default([]),
  skillIds: z.array(objectIdSchema).max(20).default([]),
  languages: z
    .array(
      z.object({
        name: z.string().trim().min(2).max(60),
        proficiency: z.enum(FREELANCER_LANGUAGE_PROFICIENCIES).default('FLUENT')
      })
    )
    .max(10)
    .default([]),
  pricingModel: z.enum(FREELANCER_PRICING_MODELS).default('HOURLY'),
  hourlyRate: z.coerce.number().min(0).max(100000).nullable().optional(),
  fixedStartingPrice: z.coerce.number().min(0).max(1000000).nullable().optional(),
  currency: z.enum(FREELANCER_CURRENCIES).default('USD'),
  availabilityStatus: z.enum(FREELANCER_AVAILABILITY_STATUSES).default('AVAILABLE'),
  portfolioItems: z
    .array(
      z.object({
        title: z.string().trim().min(2).max(120),
        description: z.string().trim().max(1000).optional().default(''),
        projectUrl: optionalHttpsUrlSchema,
        repositoryUrl: optionalHttpsUrlSchema,
        imageUrl: optionalHttpsUrlSchema,
        skillsUsed: z.array(z.string().trim().min(1).max(60)).max(10).default([])
      })
    )
    .max(10)
    .default([]),
  education: z
    .array(
      z.object({
        institution: z.string().trim().min(2).max(140),
        degree: z.string().trim().min(2).max(120),
        fieldOfStudy: z.string().trim().max(120).optional().default(''),
        startYear: z.coerce.number().int().min(1950).max(2100).nullable().optional(),
        endYear: z.coerce.number().int().min(1950).max(2100).nullable().optional()
      })
    )
    .max(10)
    .default([]),
  certifications: z
    .array(
      z.object({
        name: z.string().trim().min(2).max(140),
        issuer: z.string().trim().min(2).max(140),
        issueYear: z.coerce.number().int().min(1950).max(2100).nullable().optional(),
        credentialUrl: optionalHttpsUrlSchema
      })
    )
    .max(10)
    .default([]),
  isPublic: z.boolean().optional(),
  submitForReview: z.boolean().optional().default(false),
  version: z.coerce.number().int().min(0).optional()
});

export const updateVisibilitySchema = z
  .object({
    isPublic: z.boolean().optional(),
    availabilityStatus: z.enum(FREELANCER_AVAILABILITY_STATUSES).optional(),
    version: z.coerce.number().int().min(0).optional()
  })
  .refine((data) => data.isPublic !== undefined || data.availabilityStatus !== undefined, {
    message: 'At least one of isPublic or availabilityStatus must be provided'
  });

export const listPublicFreelancersQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  countryCode: countryCodeSchema.optional(),
  locationId: objectIdSchema.optional(),
  categoryId: objectIdSchema.optional(),
  skillIds: z.string().trim().max(400).optional(),
  minExperience: z.coerce.number().int().min(0).max(60).optional(),
  maxExperience: z.coerce.number().int().min(0).max(60).optional(),
  availabilityStatus: z.enum(['AVAILABLE', 'BUSY']).optional(),
  maxRate: z.coerce.number().min(0).max(1000000).optional(),
  currency: z.enum(FREELANCER_CURRENCIES).optional(),
  sort: z
    .enum(['newest', 'experience_desc', 'rate_asc', 'rate_desc', 'rating_desc'])
    .default('newest'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(30).default(12)
});

export const listAdminFreelancersQuerySchema = z.object({
  moderationStatus: z.enum(FREELANCER_MODERATION_STATUSES).optional(),
  countryCode: countryCodeSchema.optional(),
  isPublic: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20)
});

export const moderateFreelancerProfileSchema = z
  .object({
    action: z.enum(['APPROVE', 'REJECT', 'HIDE', 'RESTORE']),
    note: z.string().trim().max(500).optional(),
    version: z.coerce.number().int().min(0).optional()
  })
  .refine(
    (data) => {
      if (data.action === 'REJECT') {
        return Boolean(data.note && data.note.trim().length >= 5);
      }
      return true;
    },
    { message: 'A rejection reason of at least 5 characters is required', path: ['note'] }
  );

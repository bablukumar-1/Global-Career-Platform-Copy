import { z } from 'zod';
import { GOV_POST_TYPES, GOV_VERIFICATION_STATUSES } from '../../models/governmentPost.model.js';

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

const postTypeEnum = z.enum(/** @type {[string, ...string[]]} */ ([...GOV_POST_TYPES]));
const statusEnum = z.enum(/** @type {[string, ...string[]]} */ ([...GOV_VERIFICATION_STATUSES]));
const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ID format');
const countryCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/, 'Country code must be 2 uppercase letters');

export const govIdParamSchema = z.object({
  id: objectIdSchema
});

export const govDetailParamSchema = z.object({
  countryCode: countryCodeSchema,
  postType: postTypeEnum,
  slug: z.string().trim().toLowerCase().min(1).max(240)
});

export const listPublicGovQuerySchema = z.object({
  countryCode: countryCodeSchema.optional(),
  postType: postTypeEnum.optional(),
  locationId: objectIdSchema.optional(),
  q: z.string().trim().max(120).optional(),
  sort: z.enum(['latest', 'deadline']).default('latest'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12)
});

export const listAdminGovQuerySchema = z.object({
  countryCode: countryCodeSchema.optional(),
  postType: postTypeEnum.optional(),
  verificationStatus: statusEnum.optional(),
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});

export const createGovPostSchema = z.object({
  postType: postTypeEnum,
  title: z.string().trim().min(3).max(220),
  departmentName: z.string().trim().min(2).max(180),
  countryCode: countryCodeSchema,
  isNational: z.boolean().default(false),
  locationIds: z.array(objectIdSchema).max(20).default([]),
  vacancyCount: z.number().int().min(0).nullable().optional(),
  qualification: z.string().trim().max(400).nullable().optional(),
  eligibilityCriteria: z.string().trim().max(2000).nullable().optional(),
  ageLimit: z.string().trim().max(200).nullable().optional(),
  salaryPayScale: z.string().trim().max(200).nullable().optional(),
  applicationFee: z.string().trim().max(400).nullable().optional(),
  applicationStartDate: z.coerce.date().nullable().optional(),
  lastDate: z.coerce.date().nullable().optional(),
  examDate: z.coerce.date().nullable().optional(),
  notificationDate: z.coerce.date().nullable().optional(),
  officialNotificationUrl: optionalHttpUrlSchema,
  officialApplicationUrl: optionalHttpUrlSchema,
  sourceOrganization: z.string().trim().min(2).max(180),
  sourceUrl: httpUrlSchema,
  expiresAt: z.coerce.date().nullable().optional(),
  submitForVerification: z.boolean().default(false)
});

export const updateGovPostSchema = createGovPostSchema.partial().extend({
  version: z.number().int().min(0).optional()
});

export const transitionGovStatusSchema = z.object({
  action: z.enum(['SUBMIT', 'VERIFY', 'REJECT', 'PUBLISH', 'UNPUBLISH', 'ARCHIVE']),
  note: z.string().trim().max(500).optional()
});

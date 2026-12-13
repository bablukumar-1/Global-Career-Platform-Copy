import { z } from 'zod';
import { ALERT_PORTAL_CODES, ALERT_TARGET_TYPES } from '../../models/alert.model.js';
import { GOV_POST_TYPES } from '../../models/governmentPost.model.js';

const countryCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/, 'Country code must be 2 uppercase letters');

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ID format');
const postTypeEnum = z.enum(/** @type {[string, ...string[]]} */ ([...GOV_POST_TYPES]));

export const tickerQuerySchema = z.object({
  countryCode: countryCodeSchema.optional(),
  limit: z.coerce.number().int().min(1).max(30).default(15)
});

export const alertsHubQuerySchema = z.object({
  portal: z.enum(ALERT_PORTAL_CODES).optional(),
  countryCode: countryCodeSchema.optional(),
  postType: z.enum(/** @type {[string, ...string[]]} */ ([...GOV_POST_TYPES, 'PRIVATE_JOB', 'FREELANCE_PROJECT'])).optional(),
  usePreferences: z.coerce.boolean().default(false),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(30).default(15)
});

export const upsertAlertPreferencesSchema = z.object({
  countries: z.array(countryCodeSchema).max(20).default([]),
  locationIds: z.array(objectIdSchema).max(50).default([]),
  postTypes: z.array(postTypeEnum).max(GOV_POST_TYPES.length).default([]),
  portals: z.array(z.enum(['GOV', 'PRIVATE', 'FREELANCE'])).max(3).default(['GOV', 'PRIVATE']),
  categoryIds: z.array(objectIdSchema).max(30).default([]),
  qualifications: z.array(z.string().trim().min(1).max(100)).max(20).default([]),
  keywords: z.string().trim().max(200).default(''),
  isActive: z.boolean().default(true),
  digestFrequency: z.enum(['OFF', 'DAILY', 'WEEKLY']).default('OFF'),
  emailDigestConsent: z.boolean().default(false),
  digestTimezone: z.string().trim().min(1).max(60).default('UTC'),
  digestPreferredHour: z.coerce.number().int().min(0).max(23).default(8),
  version: z.number().int().min(0).optional()
});

export const digestUnsubscribeQuerySchema = z.object({
  token: z.string().trim().min(10).max(500)
});

export const toggleAlertStatusSchema = z.object({
  isActive: z.boolean()
});

export const alertIdParamSchema = z.object({
  id: objectIdSchema
});

export const adminAlertsQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  portalCode: z.enum(ALERT_PORTAL_CODES).optional(),
  countryCode: countryCodeSchema.optional(),
  isPinned: z.enum(['true', 'false']).optional(),
  isActive: z.enum(['true', 'false']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20)
});

export const lookupAlertTargetsQuerySchema = z.object({
  targetType: z.enum(ALERT_TARGET_TYPES),
  q: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(25).default(15)
});

export const createAdminAlertSchema = z.object({
  targetType: z.enum(ALERT_TARGET_TYPES),
  targetId: objectIdSchema,
  title: z.string().trim().min(3).max(220).optional(),
  isActive: z.boolean().default(true),
  expiresAt: z.coerce.date().nullable().optional()
});

export const updateAdminAlertSchema = z.object({
  title: z.string().trim().min(3).max(220).optional(),
  isActive: z.boolean().optional(),
  expiresAt: z.coerce.date().nullable().optional(),
  version: z.number().int().min(0).optional()
});

export const toggleAdminAlertStatusSchema = z.object({
  isActive: z.boolean(),
  version: z.number().int().min(0).optional()
});

export const pinAdminAlertSchema = z.object({
  isPinned: z.boolean(),
  version: z.number().int().min(0).optional()
});

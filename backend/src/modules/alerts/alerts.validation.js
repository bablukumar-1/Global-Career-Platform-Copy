import { z } from 'zod';
import { GOV_POST_TYPES } from '../../models/governmentPost.model.js';

const countryCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/, 'Country code must be 2 uppercase letters');

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid location ID format');
const postTypeEnum = z.enum(/** @type {[string, ...string[]]} */ ([...GOV_POST_TYPES]));

export const tickerQuerySchema = z.object({
  countryCode: countryCodeSchema.optional(),
  limit: z.coerce.number().int().min(1).max(30).default(15)
});

export const upsertAlertPreferencesSchema = z.object({
  countries: z.array(countryCodeSchema).max(20).default([]),
  locationIds: z.array(objectIdSchema).max(50).default([]),
  postTypes: z.array(postTypeEnum).max(GOV_POST_TYPES.length).default([]),
  qualifications: z.array(z.string().trim().min(1).max(100)).max(20).default([]),
  keywords: z.string().trim().max(200).default(''),
  isActive: z.boolean().default(true),
  version: z.number().int().min(0).optional()
});

export const toggleAlertStatusSchema = z.object({
  isActive: z.boolean()
});

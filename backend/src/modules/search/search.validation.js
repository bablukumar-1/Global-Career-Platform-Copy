/**
 * @fileoverview Zod validation schemas for Global Search API.
 */

import { z } from 'zod';
import { GOV_POST_TYPES } from '../../models/governmentPost.model.js';
import { JOB_EMPLOYMENT_TYPES, JOB_WORK_MODES } from '../../models/job.model.js';

const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, 'Invalid ObjectId format');

export const globalSearchQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  portal: z.enum(['GOV', 'PRIVATE', 'FREELANCE', 'BLOG']).optional(),
  countryCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, 'Invalid 2-letter country code')
    .optional(),
  locationId: objectIdSchema.optional(),
  categoryId: objectIdSchema.optional(),
  postType: z.enum(GOV_POST_TYPES).optional(),
  employmentType: z.enum(JOB_EMPLOYMENT_TYPES).optional(),
  workMode: z.enum(JOB_WORK_MODES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(30).default(12)
});

/**
 * @fileoverview Zod validation schemas for Phase 4.5 Double-Blind Ratings & Reviews (OD-17, OD-36, OD-37).
 */

import { z } from 'zod';

const objectIdSchema = z.string().trim().regex(/^[a-fA-F0-9]{24}$/, 'Invalid ObjectId format');
const starSchema = z.coerce.number().int().min(1).max(5);

export const reviewProjectIdParamSchema = z.object({
  projectId: objectIdSchema
});

export const reviewIdParamSchema = z.object({
  reviewId: objectIdSchema
});

export const reviewUsernameParamSchema = z.object({
  username: z.string().trim().toLowerCase().min(2).max(50)
});

const subRatingsInputSchema = z
  .object({
    communication: starSchema.optional(),
    quality: starSchema.optional(),
    timeliness: starSchema.optional()
  })
  .optional()
  .default({});

export const submitReviewSchema = z.object({
  rating: starSchema,
  subRatings: subRatingsInputSchema,
  comment: z
    .string()
    .trim()
    .min(20, 'Review comment must be at least 20 characters')
    .max(1500, 'Review comment cannot exceed 1500 characters'),
  displayMode: z.enum(['PUBLIC', 'ANONYMOUS']).optional().default('PUBLIC')
});

export const editReviewSchema = z.object({
  rating: starSchema.optional(),
  subRatings: subRatingsInputSchema.optional(),
  comment: z.string().trim().min(20).max(1500).optional(),
  displayMode: z.enum(['PUBLIC', 'ANONYMOUS']).optional(),
  version: z.coerce.number().int().min(0).optional()
});

export const replyReviewSchema = z.object({
  replyText: z
    .string()
    .trim()
    .min(10, 'Reply must be at least 10 characters')
    .max(1000, 'Reply cannot exceed 1000 characters')
});

export const flagReviewSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(10, 'Report reason must be at least 10 characters (OD-36)')
    .max(500)
});

export const moderateReviewSchema = z.object({
  action: z.enum(['HIDE', 'RESTORE']),
  reason: z
    .string()
    .trim()
    .min(10, 'Moderation reason must be at least 10 characters (OD-36)')
    .max(500)
});

export const listPublicReviewsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(10)
});

export const listAdminReviewsQuerySchema = z.object({
  blindStatus: z.enum(['BLIND_PENDING', 'PUBLISHED', 'HIDDEN', '']).optional(),
  flaggedOnly: z.coerce.boolean().optional().default(false),
  countryCode: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/).optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20)
});

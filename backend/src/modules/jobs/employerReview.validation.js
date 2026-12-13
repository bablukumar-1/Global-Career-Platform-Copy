/**
 * @fileoverview Zod validation schemas for Verified Employer Ratings & Reviews (Phase 8.2, OD-55).
 */

import { z } from 'zod';

const objectIdRegex = /^[a-f\d]{24}$/i;

export const employerIdParamSchema = z.object({
  employerId: z.string().trim().regex(objectIdRegex, 'Invalid employerId')
});

export const reviewIdParamSchema = z.object({
  reviewId: z.string().trim().regex(objectIdRegex, 'Invalid reviewId')
});

export const createEmployerReviewSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().min(20, 'Review must be at least 20 characters').max(1500)
});

export const reportEmployerReviewSchema = z.object({
  reason: z.string().trim().min(10, 'Report reason must be at least 10 characters').max(500)
});

export const moderateEmployerReviewSchema = z.object({
  action: z.enum(['HIDE', 'RESTORE']),
  reason: z.string().trim().min(10, 'Moderation reason must be at least 10 characters').max(500)
});

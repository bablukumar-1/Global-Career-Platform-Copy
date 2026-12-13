/**
 * @fileoverview Zod validation schemas for Phase 4.4 Active Project Workspace, Completion, Cancellation & Disputes.
 */

import { z } from 'zod';

const objectIdRegex = /^[a-fA-F0-9]{24}$/;
const objectIdSchema = z.string().trim().regex(objectIdRegex, 'Invalid ObjectId format');

const httpsUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(
    (val) => {
      try {
        return new URL(val).protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'Link URL must be a valid https:// URL (OD-23)' }
  );

const deliverableLinkInputSchema = z.object({
  title: z.string().trim().min(2).max(120),
  url: httpsUrlSchema
});

export const workspaceProjectIdParamSchema = z.object({
  projectId: objectIdSchema
});

export const postProgressSchema = z.object({
  summary: z.string().trim().min(10, 'Progress note must be at least 10 characters').max(1000),
  links: z.array(deliverableLinkInputSchema).max(5).optional().default([]),
  version: z.coerce.number().int().min(0).optional()
});

export const requestCompletionSchema = z.object({
  note: z.string().trim().min(20, 'Completion summary must be at least 20 characters').max(2000),
  deliverables: z.array(deliverableLinkInputSchema).max(5).optional().default([]),
  version: z.coerce.number().int().min(0).optional()
});

export const confirmCompletionSchema = z.object({
  version: z.coerce.number().int().min(0).optional()
});

export const rejectCompletionSchema = z.object({
  reason: z.string().trim().min(10, 'Rejection reason must be at least 10 characters (OD-31)').max(500),
  version: z.coerce.number().int().min(0).optional()
});

export const extendDeadlineSchema = z.object({
  deadlineAt: z
    .union([z.string().trim(), z.date()])
    .transform((val) => (val instanceof Date ? val : new Date(val)))
    .refine((val) => !Number.isNaN(val.getTime()), { message: 'Invalid deadline date' })
    .refine((val) => val.getTime() > Date.now(), { message: 'New deadline must be in the future' })
    .refine((val) => val.getTime() <= Date.now() + 366 * 24 * 60 * 60 * 1000, {
      message: 'Deadline cannot be extended more than 365 days ahead (OD-35)'
    }),
  reason: z.string().trim().max(500).optional().default(''),
  version: z.coerce.number().int().min(0).optional()
});

export const requestCancellationSchema = z.object({
  reason: z.string().trim().min(10, 'Cancellation reason must be at least 10 characters').max(500),
  version: z.coerce.number().int().min(0).optional()
});

export const confirmCancellationSchema = z.object({
  version: z.coerce.number().int().min(0).optional()
});

export const openDisputeSchema = z.object({
  reason: z.string().trim().min(10, 'Dispute reason must be at least 10 characters').max(1000),
  version: z.coerce.number().int().min(0).optional()
});

export const resolveDisputeSchema = z.object({
  outcome: z.enum(['IN_PROGRESS', 'COMPLETED', 'CANCELLED']),
  resolutionNote: z.string().trim().min(10, 'Resolution note must be at least 10 characters').max(1000),
  version: z.coerce.number().int().min(0).optional()
});

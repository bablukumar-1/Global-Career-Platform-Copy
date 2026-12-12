/**
 * @fileoverview Zod validation schemas for Phase 4.3 Freelance Proposals, Bidding & Acceptance.
 */

import { z } from 'zod';
import { PROPOSAL_STATUSES } from '../../models/freelanceProposal.model.js';

const objectIdRegex = /^[a-fA-F0-9]{24}$/;
const objectIdSchema = z.string().trim().regex(objectIdRegex, 'Invalid ObjectId format');

export const proposalIdParamSchema = z.object({
  id: objectIdSchema
});

export const projectIdParamSchema = z.object({
  id: objectIdSchema
});

/**
 * Validates currency decimal precision (2 minor-unit decimal places for USD/INR/AED/GBP/EUR/RUB).
 */
const currencyAmountSchema = z.coerce
  .number()
  .finite('Proposed amount must be a finite number')
  .positive('Proposed amount must be greater than 0')
  .max(10000000, 'Proposed amount exceeds maximum allowed limit')
  .refine((val) => Math.abs(val * 100 - Math.round(val * 100)) < 1e-8, {
    message: 'Proposed amount supports at most 2 decimal places for the project currency'
  });

export const submitOrReviseProposalSchema = z.object({
  proposedAmount: currencyAmountSchema,
  deliveryDays: z.coerce
    .number()
    .int('Delivery timeline must be a whole number of days')
    .min(1, 'Delivery timeline must be at least 1 day')
    .max(365, 'Delivery timeline cannot exceed 365 days'),
  coverLetter: z
    .string()
    .trim()
    .min(50, 'Cover letter must be at least 50 characters')
    .max(4000, 'Cover letter cannot exceed 4000 characters'),
  portfolioIndices: z.array(z.coerce.number().int().min(0).max(9)).max(5).optional().default([]),
  version: z.coerce.number().int().min(0).optional()
});

export const withdrawProposalSchema = z.object({
  version: z.coerce.number().int().min(0).optional()
});

export const listFreelancerProposalsQuerySchema = z.object({
  status: z.enum(PROPOSAL_STATUSES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20)
});

export const listClientProposalsQuerySchema = z.object({
  status: z.enum(PROPOSAL_STATUSES).optional(),
  sort: z.enum(['newest', 'amount_asc', 'amount_desc', 'delivery_asc']).default('newest'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20)
});

export const clientProposalActionSchema = z.object({
  note: z.string().trim().max(500).optional().default(''),
  version: z.coerce.number().int().min(0).optional()
});

/**
 * @fileoverview Zod validation schemas for Support & Official-Source Correction Inquiries (Phase 8.3, OD-56).
 */

import { z } from 'zod';
import {
  SUPPORT_INQUIRY_CATEGORIES,
  SUPPORT_INQUIRY_STATUSES
} from '../../models/supportInquiry.model.js';

const objectIdRegex = /^[a-f\d]{24}$/i;

export const inquiryIdParamSchema = z.object({
  id: z.string().trim().regex(objectIdRegex, 'Invalid inquiry id')
});

export const createSupportInquirySchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
  category: z.enum(SUPPORT_INQUIRY_CATEGORIES),
  portalCode: z.enum(['GOV', 'PRIVATE', 'FREELANCE', 'TOOLS', 'BLOG', 'GENERAL']).optional().default('GENERAL'),
  countryCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, 'Country code must be 2 uppercase letters')
    .nullable()
    .optional(),
  referenceUrl: z
    .string()
    .trim()
    .url('Reference URL must be a valid URL')
    .refine((val) => val.startsWith('https://'), 'Reference URL must use HTTPS')
    .nullable()
    .optional(),
  subject: z.string().trim().min(5).max(160),
  message: z.string().trim().min(20).max(3000),
  honeypot: z.string().max(0, 'Invalid submission').optional().default('')
});

export const listAdminSupportInquiriesQuerySchema = z.object({
  status: z.enum(SUPPORT_INQUIRY_STATUSES).optional(),
  category: z.enum(SUPPORT_INQUIRY_CATEGORIES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20)
});

export const updateAdminSupportInquirySchema = z.object({
  status: z.enum(SUPPORT_INQUIRY_STATUSES),
  resolutionNote: z.string().trim().min(5).max(1000).optional()
});

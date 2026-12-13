/**
 * @fileoverview Zod validation schemas for Phase 5.2 Structured Resume Builder & Management (OD-42).
 */

import { z } from 'zod';
import { RESUME_TEMPLATES } from '../../models/resume.model.js';

const objectIdSchema = z.string().trim().regex(/^[a-fA-F0-9]{24}$/, 'Invalid ObjectId format');

const optionalHttpsUrlSchema = z
  .union([z.string().trim().max(500), z.literal(''), z.null()])
  .optional()
  .transform((val) => (val === '' || val === undefined ? null : val))
  .refine(
    (val) => {
      if (val === null) return true;
      try {
        return new URL(val).protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'URL must use https:// scheme' }
  );

export const resumeIdParamSchema = z.object({
  id: objectIdSchema
});

export const upsertResumeSchema = z.object({
  title: z.string().trim().min(2).max(120),
  templateKey: z.enum(RESUME_TEMPLATES).optional().default('CLASSIC'),
  personalInfo: z.object({
    fullName: z.string().trim().min(2).max(120),
    headline: z.string().trim().max(160).optional().default(''),
    email: z.string().trim().max(160).optional().default(''),
    phone: z.string().trim().max(40).optional().default(''),
    locationLabel: z.string().trim().max(120).optional().default(''),
    portfolioUrl: optionalHttpsUrlSchema,
    linkedinUrl: optionalHttpsUrlSchema
  }),
  summary: z.string().trim().max(2000).optional().default(''),
  experience: z
    .array(
      z.object({
        company: z.string().trim().min(1).max(140),
        role: z.string().trim().min(1).max(140),
        location: z.string().trim().max(120).optional().default(''),
        startDate: z.string().trim().min(2).max(30),
        endDate: z.string().trim().max(30).optional().default('Present'),
        highlights: z.string().trim().max(1500).optional().default('')
      })
    )
    .max(20)
    .optional()
    .default([]),
  education: z
    .array(
      z.object({
        institution: z.string().trim().min(1).max(140),
        degree: z.string().trim().min(1).max(140),
        fieldOfStudy: z.string().trim().max(120).optional().default(''),
        startYear: z.string().trim().max(12).optional().default(''),
        endYear: z.string().trim().max(12).optional().default('')
      })
    )
    .max(15)
    .optional()
    .default([]),
  skills: z.array(z.string().trim().min(1).max(60)).max(40).optional().default([]),
  projects: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(140),
        summary: z.string().trim().max(800).optional().default(''),
        url: optionalHttpsUrlSchema
      })
    )
    .max(15)
    .optional()
    .default([]),
  certifications: z.array(z.string().trim().min(1).max(140)).max(15).optional().default([]),
  languages: z.array(z.string().trim().min(1).max(60)).max(15).optional().default([]),
  isDefault: z.boolean().optional().default(false),
  version: z.coerce.number().int().min(0).optional()
});

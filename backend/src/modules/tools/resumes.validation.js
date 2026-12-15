/**
 * @fileoverview Zod validation schemas for Structured Resume Builder & Management.
 */

import { z } from 'zod';
import { DEFAULT_SECTION_ORDER, RESUME_TEMPLATES } from '../../models/resume.model.js';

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

const requiredHttpsUrlSchema = z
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
    { message: 'URL must use https:// scheme' }
  );

const optionalPhotoSchema = z
  .union([z.string().trim().max(450000), z.literal(''), z.null()])
  .optional()
  .transform((val) => (val === '' || val === undefined ? null : val))
  .refine(
    (val) => {
      if (val === null) return true;
      if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(val)) {
        return true;
      }
      try {
        return new URL(val).protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'Photo must be a valid https:// image URL or PNG/JPEG/WEBP base64 data URI' }
  );

const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, 'Color must be a 6-digit hex code');

const shortStringArray = (maxItems = 25, maxLen = 160) =>
  z.array(z.string().trim().min(1).max(maxLen)).max(maxItems).optional().default([]);

export const resumeIdParamSchema = z.object({
  id: objectIdSchema
});

export const upsertResumeSchema = z.object({
  title: z.string().trim().min(2).max(120),
  templateKey: z.enum(RESUME_TEMPLATES).optional().default('MODERN_PROFESSIONAL'),
  personalInfo: z.object({
    fullName: z.string().trim().min(2).max(120),
    headline: z.string().trim().max(160).optional().default(''),
    email: z.string().trim().max(160).optional().default(''),
    phone: z.string().trim().max(40).optional().default(''),
    country: z.string().trim().max(80).optional().default(''),
    locationLabel: z.string().trim().max(120).optional().default(''),
    photoDataUrl: optionalPhotoSchema,
    portfolioUrl: optionalHttpsUrlSchema,
    linkedinUrl: optionalHttpsUrlSchema,
    githubUrl: optionalHttpsUrlSchema,
    otherLinks: z
      .array(
        z.object({
          label: z.string().trim().min(1).max(60),
          url: requiredHttpsUrlSchema
        })
      )
      .max(6)
      .optional()
      .default([])
  }),
  summary: z.string().trim().max(2500).optional().default(''),
  careerObjective: z.string().trim().max(1000).optional().default(''),
  strengths: shortStringArray(15, 120),
  experience: z
    .array(
      z.object({
        company: z.string().trim().min(1).max(140),
        role: z.string().trim().min(1).max(140),
        location: z.string().trim().max(120).optional().default(''),
        startDate: z.string().trim().min(2).max(30),
        endDate: z.string().trim().max(30).optional().default('Present'),
        isCurrent: z.boolean().optional().default(false),
        highlights: z.string().trim().max(2000).optional().default(''),
        achievements: z.string().trim().max(1500).optional().default('')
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
        endYear: z.string().trim().max(12).optional().default(''),
        grade: z.string().trim().max(40).optional().default('')
      })
    )
    .max(15)
    .optional()
    .default([]),
  skills: shortStringArray(50, 60),
  skillGroups: z
    .object({
      technical: shortStringArray(40, 60),
      soft: shortStringArray(25, 60),
      proficiencies: z
        .array(
          z.object({
            name: z.string().trim().min(1).max(60),
            level: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT']).optional().default('INTERMEDIATE')
          })
        )
        .max(30)
        .optional()
        .default([])
    })
    .optional()
    .default({ technical: [], soft: [], proficiencies: [] }),
  projects: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(140),
        summary: z.string().trim().max(1000).optional().default(''),
        technologies: shortStringArray(15, 50),
        url: optionalHttpsUrlSchema,
        githubUrl: optionalHttpsUrlSchema,
        demoUrl: optionalHttpsUrlSchema
      })
    )
    .max(15)
    .optional()
    .default([]),
  certifications: shortStringArray(20, 140),
  certificationItems: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(160),
        issuer: z.string().trim().max(140).optional().default(''),
        issueDate: z.string().trim().max(30).optional().default(''),
        credentialUrl: optionalHttpsUrlSchema
      })
    )
    .max(20)
    .optional()
    .default([]),
  languages: shortStringArray(15, 60),
  awards: shortStringArray(20, 180),
  achievements: shortStringArray(20, 220),
  volunteer: shortStringArray(15, 220),
  internships: shortStringArray(15, 220),
  publications: shortStringArray(15, 240),
  interests: shortStringArray(20, 80),
  referencesText: z.string().trim().max(800).optional().default(''),
  customSections: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(60),
        title: z.string().trim().min(1).max(100),
        items: shortStringArray(20, 220)
      })
    )
    .max(8)
    .optional()
    .default([]),
  designSettings: z
    .object({
      primaryColor: hexColorSchema.optional().default('#1e3a8a'),
      headingColor: hexColorSchema.optional().default('#0f172a'),
      textColor: hexColorSchema.optional().default('#334155'),
      fontFamily: z.enum(['NUNITO_SANS', 'INTER', 'GEORGIA', 'SYSTEM_SANS']).optional().default('NUNITO_SANS'),
      fontSize: z.enum(['COMPACT', 'STANDARD', 'COMFORTABLE']).optional().default('STANDARD'),
      lineSpacing: z.enum(['TIGHT', 'NORMAL', 'RELAXED']).optional().default('NORMAL'),
      showPhoto: z.boolean().optional().default(true)
    })
    .optional()
    .default({
      primaryColor: '#1e3a8a',
      headingColor: '#0f172a',
      textColor: '#334155',
      fontFamily: 'NUNITO_SANS',
      fontSize: 'STANDARD',
      lineSpacing: 'NORMAL',
      showPhoto: true
    }),
  sectionOrder: shortStringArray(20, 60).default([...DEFAULT_SECTION_ORDER]),
  hiddenSections: shortStringArray(20, 60),
  isDefault: z.boolean().optional().default(false),
  version: z.coerce.number().int().min(0).optional()
});

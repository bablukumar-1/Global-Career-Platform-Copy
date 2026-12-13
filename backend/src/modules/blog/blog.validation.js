/**
 * @fileoverview Zod validation schemas for Phase 5.3 Career Blog & Admin CMS.
 */

import { z } from 'zod';
import { BLOG_POST_STATUSES, BLOG_RELATED_PORTALS } from '../../models/blogPost.model.js';

const objectIdSchema = z.string().trim().regex(/^[a-fA-F0-9]{24}$/, 'Invalid ObjectId format');
const countryCodeSchema = z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, 'Invalid country code');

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
    { message: 'Cover image URL must use https:// scheme (OD-23)' }
  );

export const blogPostIdParamSchema = z.object({
  id: objectIdSchema
});

export const blogSlugParamSchema = z.object({
  slug: z.string().trim().toLowerCase().min(2).max(220)
});

export const listPublicBlogQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  categorySlug: z.string().trim().toLowerCase().max(120).optional(),
  tag: z.string().trim().toLowerCase().max(60).optional(),
  countryCode: countryCodeSchema.optional(),
  relatedPortal: z.enum(BLOG_RELATED_PORTALS).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(30).default(12)
});

export const listAdminBlogQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  status: z.enum(BLOG_POST_STATUSES).optional(),
  countryCode: countryCodeSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20)
});

export const upsertBlogPostSchema = z.object({
  title: z.string().trim().min(5).max(200),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be URL-safe kebab-case')
    .max(220)
    .optional(),
  excerpt: z.string().trim().min(20).max(500),
  contentHtml: z.string().trim().min(30).max(100000),
  coverImageUrl: optionalHttpsUrlSchema,
  categoryId: objectIdSchema,
  tags: z.array(z.string().trim().toLowerCase().min(1).max(40)).max(10).optional().default([]),
  countryCode: z.union([countryCodeSchema, z.literal(''), z.null()]).optional().transform((v) => (v ? v : null)),
  relatedPortal: z.enum(BLOG_RELATED_PORTALS).optional().default('GENERAL'),
  seoTitle: z.string().trim().max(160).optional().nullable(),
  seoDescription: z.string().trim().max(320).optional().nullable(),
  version: z.coerce.number().int().min(0).optional()
});

export const changeBlogStatusSchema = z.object({
  action: z.enum(['PUBLISH', 'SCHEDULE', 'ARCHIVE', 'UNPUBLISH']),
  scheduledFor: z
    .union([z.string().trim(), z.date()])
    .optional()
    .transform((val) => (val === undefined ? undefined : val instanceof Date ? val : new Date(val))),
  version: z.coerce.number().int().min(0).optional()
});

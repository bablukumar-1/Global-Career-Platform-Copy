/**
 * @fileoverview Zod validation schemas for Phase 6 analytics ingestion and reporting endpoints.
 */

import { z } from 'zod';
import {
  ANALYTICS_EVENT_TYPES,
  ANALYTICS_PORTAL_CODES,
  ANALYTICS_TARGET_TYPES
} from '../../models/analyticsEvent.model.js';

const objectIdRegex = /^[a-f\d]{24}$/i;
const uuidOrTokenRegex = /^[a-zA-Z0-9_-]{8,64}$/;
const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

const singleEventSchema = z.object({
  eventType: z.enum(ANALYTICS_EVENT_TYPES),
  portalCode: z.enum(ANALYTICS_PORTAL_CODES).default('GLOBAL'),
  activeSiteCountry: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/)
    .optional(),
  visitorId: z.string().trim().regex(uuidOrTokenRegex, 'Invalid visitorId'),
  sessionId: z.string().trim().regex(uuidOrTokenRegex, 'Invalid sessionId'),
  isNewVisitor: z.boolean().default(false),
  routePath: z.string().trim().max(300).default('/'),
  targetType: z.enum(ANALYTICS_TARGET_TYPES).optional(),
  targetId: z.string().trim().regex(objectIdRegex).optional(),
  searchKeyword: z.string().trim().max(150).optional(),
  searchResultsCount: z.coerce.number().int().min(0).max(1000000).optional(),
  toolSlug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]{2,60}$/)
    .optional(),
  referrer: z.string().trim().max(500).optional(),
  utmSource: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9._-]{1,50}$/)
    .optional()
});

export const ingestAnalyticsEventsSchema = z.object({
  body: z.union([
    singleEventSchema,
    z.object({
      events: z.array(singleEventSchema).min(1).max(10)
    })
  ])
});

export const analyticsFilterQuerySchema = z.object({
  query: z
    .object({
      preset: z.enum(['today', '7d', '30d', '90d', 'custom']).default('30d'),
      from: z.string().regex(isoDateRegex).optional(),
      to: z.string().regex(isoDateRegex).optional(),
      portalCode: z.enum(ANALYTICS_PORTAL_CODES).optional(),
      countryCode: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[A-Z]{2}|UNKNOWN$/)
        .optional(),
      limit: z.coerce.number().int().min(1).max(50).default(15)
    })
    .refine(
      (q) => q.preset !== 'custom' || (Boolean(q.from) && Boolean(q.to)),
      { message: 'Both from and to dates are required for custom preset' }
    )
});

export const analyticsExportQuerySchema = z.object({
  query: z
    .object({
      preset: z.enum(['today', '7d', '30d', '90d', 'custom']).default('30d'),
      from: z.string().regex(isoDateRegex).optional(),
      to: z.string().regex(isoDateRegex).optional(),
      portalCode: z.enum(ANALYTICS_PORTAL_CODES).optional(),
      countryCode: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[A-Z]{2}|UNKNOWN$/)
        .optional(),
      format: z.enum(['csv', 'json']).default('csv')
    })
    .refine(
      (q) => q.preset !== 'custom' || (Boolean(q.from) && Boolean(q.to)),
      { message: 'Both from and to dates are required for custom preset' }
    )
});

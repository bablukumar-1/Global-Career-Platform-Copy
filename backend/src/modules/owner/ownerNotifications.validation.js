/**
 * @fileoverview Zod validation schemas for Owner Activity Notification Center.
 */

import { z } from 'zod';
import {
  OWNER_NOTIFICATION_ACTOR_ROLES,
  OWNER_NOTIFICATION_PORTALS
} from '../../models/ownerNotification.model.js';

const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, 'Invalid notification ID format');

export const ownerNotificationIdParamSchema = z.object({
  id: objectIdSchema
});

export const ownerNotificationsQuerySchema = z.object({
  view: z.enum(['all', 'unread']).default('all'),
  actorRole: z.enum(OWNER_NOTIFICATION_ACTOR_ROLES).optional(),
  portalCode: z.enum(OWNER_NOTIFICATION_PORTALS).optional(),
  countryCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, 'Invalid 2-letter country code')
    .optional(),
  action: z.string().trim().max(80).optional(),
  q: z.string().trim().max(120).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20)
});

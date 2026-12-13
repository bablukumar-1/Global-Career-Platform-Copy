/**
 * @fileoverview Zod validation schemas for user-facing In-App Notifications (`/api/v1/notifications`).
 */

import { z } from 'zod';

const objectIdRegex = /^[a-fA-F0-9]{24}$/;

export const notificationIdParamSchema = z.object({
  id: z.string().trim().regex(objectIdRegex, 'Invalid Notification ObjectId')
});

export const listNotificationsQuerySchema = z.object({
  view: z.enum(['all', 'unread']).default('all'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20)
});

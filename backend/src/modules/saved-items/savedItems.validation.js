/**
 * @fileoverview Zod validation schemas for user Saved Items endpoints.
 */

import { z } from 'zod';
import { SAVED_ITEM_TYPES } from '../../models/savedItem.model.js';

const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, 'Invalid ObjectId format');

export const saveItemSchema = z.object({
  itemType: z.enum(SAVED_ITEM_TYPES),
  itemId: objectIdSchema
});

export const listSavedItemsQuerySchema = z.object({
  itemType: z.enum(SAVED_ITEM_TYPES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20)
});

export const savedItemIdParamSchema = z.object({
  id: objectIdSchema
});

export const unsaveByTargetQuerySchema = z.object({
  itemType: z.enum(SAVED_ITEM_TYPES),
  itemId: objectIdSchema
});

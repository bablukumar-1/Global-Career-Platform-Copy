import { z } from 'zod';
import { PORTAL_SCOPES } from '../rbac/rbac.constants.js';

const portalEnum = z.enum(/** @type {[string, ...string[]]} */ ([...PORTAL_SCOPES]));

export const idParamSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ID format')
});

export const listCategoriesQuerySchema = z.object({
  portal: portalEnum.optional(),
  q: z.string().trim().max(100).optional(),
  includeInactive: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50)
});

export const createCategorySchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(300).optional(),
  portalScope: z.array(portalEnum).min(1).max(PORTAL_SCOPES.length),
  parentId: z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/)
    .nullable()
    .optional(),
  isActive: z.boolean().default(true)
});

export const updateCategorySchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  description: z.string().trim().max(300).optional(),
  portalScope: z.array(portalEnum).min(1).max(PORTAL_SCOPES.length).optional(),
  isActive: z.boolean().optional(),
  version: z.number().int().min(0).optional()
});

export const listSkillsQuerySchema = z.object({
  q: z.string().trim().max(80).optional(),
  categoryId: z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/)
    .optional(),
  includeInactive: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25)
});

export const createSkillSchema = z.object({
  name: z.string().trim().min(1).max(80),
  categoryId: z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/)
    .nullable()
    .optional(),
  isActive: z.boolean().default(true)
});

export const updateSkillSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  categoryId: z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/)
    .nullable()
    .optional(),
  isActive: z.boolean().optional(),
  version: z.number().int().min(0).optional()
});

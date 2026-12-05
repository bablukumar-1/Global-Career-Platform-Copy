import { z } from 'zod';

const countryCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/, 'Country code must be 2 uppercase letters (ISO 3166-1 alpha-2)');

export const countryParamSchema = z.object({
  countryCode: countryCodeSchema
});

export const locationIdParamSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid location ID format')
});

export const listLocationNodesQuerySchema = z.object({
  parentId: z
    .union([
      z.literal('null'),
      z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid parentId format')
    ])
    .optional(),
  levelKey: z.string().trim().toLowerCase().max(60).optional(),
  depth: z.coerce.number().int().min(1).max(10).optional(),
  q: z.string().trim().max(100).optional(),
  includeInactive: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25)
});

export const upsertCountryHierarchySchema = z.object({
  countryName: z.string().trim().min(2).max(100),
  levels: z
    .array(
      z.object({
        depth: z.number().int().min(1).max(10),
        key: z
          .string()
          .trim()
          .toLowerCase()
          .regex(/^[a-z0-9_]{2,60}$/, 'Level key must be lowercase alphanumeric/underscore'),
        label: z.string().trim().min(2).max(80)
      })
    )
    .min(1, 'At least one hierarchy level is required')
    .max(10)
});

export const createLocationNodeSchema = z.object({
  name: z.string().trim().min(1).max(120),
  levelKey: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{2,60}$/),
  levelDepth: z.number().int().min(1).max(10),
  parentId: z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, 'Invalid parentId')
    .nullable()
    .optional(),
  code: z.string().trim().toUpperCase().max(40).nullable().optional(),
  isActive: z.boolean().default(true)
});

export const updateLocationNodeSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  code: z.string().trim().toUpperCase().max(40).nullable().optional(),
  isActive: z.boolean().optional(),
  version: z.number().int().min(0).optional()
});

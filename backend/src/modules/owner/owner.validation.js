import { z } from 'zod';
import { ADMIN_PERMISSIONS, PORTAL_SCOPES } from '../rbac/rbac.constants.js';

const countryCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/, 'Country code must be 2 uppercase letters (ISO 3166-1 alpha-2)');

const permissionSchema = z.enum(/** @type {[string, ...string[]]} */ ([...ADMIN_PERMISSIONS]));
const portalSchema = z.enum(/** @type {[string, ...string[]]} */ ([...PORTAL_SCOPES]));

export const createAdminSchema = z.object({
  email: z.email('Valid email is required').trim().toLowerCase().max(254),
  fullName: z.string().trim().min(2).max(120),
  password: z
    .string()
    .min(8)
    .max(128)
    .regex(/[A-Z]/, 'Password must contain an uppercase letter')
    .regex(/[a-z]/, 'Password must contain a lowercase letter')
    .regex(/[0-9]/, 'Password must contain a number')
    .optional(),
  permissions: z.array(permissionSchema).max(ADMIN_PERMISSIONS.length).default([]),
  scope: z
    .object({
      portals: z.array(portalSchema).max(PORTAL_SCOPES.length).default([]),
      countries: z.array(countryCodeSchema).max(250).default([])
    })
    .default({ portals: [], countries: [] })
});

export const updateAdminPermissionsSchema = z.object({
  permissions: z.array(permissionSchema).max(ADMIN_PERMISSIONS.length).optional(),
  scope: z
    .object({
      portals: z.array(portalSchema).max(PORTAL_SCOPES.length).optional(),
      countries: z.array(countryCodeSchema).max(250).optional()
    })
    .optional(),
  status: z.enum(['ACTIVE', 'SUSPENDED']).optional(),
  revokeAll: z.boolean().optional(),
  reason: z.string().trim().max(500).optional(),
  version: z.number().int().min(0).optional()
});

export const grantAdminPermissionsSchema = z.object({
  permissions: z.array(permissionSchema).min(1).max(ADMIN_PERMISSIONS.length),
  scope: z
    .object({
      portals: z.array(portalSchema).max(PORTAL_SCOPES.length).optional(),
      countries: z.array(countryCodeSchema).max(250).optional()
    })
    .optional(),
  reason: z.string().trim().max(500).optional()
});

export const deleteAdminPermissionParamsSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ID format'),
  permission: permissionSchema
});

export const deleteAdminPermissionBodySchema = z.object({
  reason: z.string().trim().max(500).optional()
});

export const mongoIdParamSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ID format')
});

export const auditLogQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  action: z.string().trim().max(80).optional(),
  actorId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
  resourceType: z.string().trim().max(60).optional()
});

import { z } from 'zod';
import { PORTAL_SCOPES } from '../rbac/rbac.constants.js';

const portalCodeEnum = z.enum(/** @type {[string, ...string[]]} */ ([...PORTAL_SCOPES]));

export const portalCodeParamSchema = z.object({
  code: z.string().trim().toUpperCase().pipe(portalCodeEnum)
});

export const updatePortalStatusSchema = z.object({
  enabled: z.boolean(),
  maintenanceMessage: z.string().trim().max(300).optional(),
  reason: z.string().trim().max(500).optional(),
  version: z.number().int().min(0).optional()
});

import { z } from 'zod';
import { ALL_ROLES } from '../rbac/rbac.constants.js';

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid user ID format');
const roleCodeEnum = z.enum(/** @type {[string, ...string[]]} */ ([...ALL_ROLES]));

export const userIdParamSchema = z.object({
  id: objectIdSchema
});

export const listUsersQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  roleCode: roleCodeEnum.optional(),
  status: z.enum(['ACTIVE', 'SUSPENDED']).optional(),
  countryCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, 'Country code must be 2 uppercase letters')
    .optional(),
  registeredFrom: z.coerce.date().optional(),
  registeredTo: z.coerce.date().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});

export const updateUserStatusSchema = z
  .object({
    status: z.enum(['ACTIVE', 'SUSPENDED']),
    reason: z.string().trim().max(500).optional(),
    version: z.number().int().min(0).optional()
  })
  .superRefine((data, ctx) => {
    if (data.status === 'SUSPENDED' && (!data.reason || data.reason.trim().length < 5)) {
      ctx.addIssue({
        code: 'custom',
        path: ['reason'],
        message: 'A suspension reason (at least 5 characters) is required'
      });
    }
  });

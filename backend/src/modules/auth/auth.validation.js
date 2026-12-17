import { z } from 'zod';
import { PUBLIC_REGISTER_ROLES } from '../rbac/rbac.constants.js';

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must not exceed 128 characters')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one number');

export const registerSchema = z.object({
  email: z.email('Valid email is required').trim().toLowerCase().max(254),
  password: passwordSchema,
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
  role: z.enum(/** @type {[string, ...string[]]} */ ([...PUBLIC_REGISTER_ROLES]), {
    error: `Role must be one of: ${PUBLIC_REGISTER_ROLES.join(', ')}`
  }),
  phone: z.string().trim().max(30).optional(),
  countryCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, 'Country code must be 2 uppercase letters')
    .nullable()
    .optional()
});

export const loginSchema = z.object({
  email: z.email('Valid email is required').trim().toLowerCase().max(254),
  password: z.string().min(1, 'Password is required').max(128)
});

export const forgotPasswordSchema = z.object({
  email: z.email('Valid email is required').trim().toLowerCase().max(254)
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(32, 'Invalid reset token').max(256),
  newPassword: passwordSchema
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required').max(128),
    newPassword: passwordSchema
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: 'New password must be different from your current password',
    path: ['newPassword']
  });

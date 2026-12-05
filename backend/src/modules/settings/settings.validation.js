import { z } from 'zod';

export const settingKeyParamSchema = z.object({
  key: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{2,80}$/, 'Invalid setting key format')
});

export const updateSettingSchema = z.object({
  value: z.any().refine((v) => v !== undefined, 'Setting value is required'),
  description: z.string().trim().max(300).optional(),
  isPublic: z.boolean().optional(),
  version: z.number().int().min(0).optional()
});

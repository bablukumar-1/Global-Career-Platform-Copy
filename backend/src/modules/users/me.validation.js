import { z } from 'zod';

export const updateMeSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120).optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  version: z.number().int().min(0).optional()
});

import { z } from 'zod';

export const overviewQuerySchema = z.object({
  days: z.enum(['7', '30', '90', 'all']).default('all')
});

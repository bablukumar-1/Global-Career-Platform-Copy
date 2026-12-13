import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

/**
 * Zod v4 schema for validating backend environment variables at startup.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  MONGODB_URI: z
    .string({ error: 'MONGODB_URI is required' })
    .min(1, 'MONGODB_URI cannot be empty')
    .refine(
      (uri) => uri.startsWith('mongodb://') || uri.startsWith('mongodb+srv://'),
      'MONGODB_URI must start with mongodb:// or mongodb+srv://'
    ),
  CORS_ORIGINS: z.string().default('http://localhost:4200'),
  REQUEST_BODY_LIMIT: z.string().default('100kb'),
  JWT_ACCESS_SECRET: z
    .string({ error: 'JWT_ACCESS_SECRET is required' })
    .min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_ISSUER: z.string().min(1).default('gljobfinder-api'),
  JWT_AUDIENCE: z.string().min(1).default('gljobfinder-web'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(30).default(7),
  PASSWORD_RESET_TTL_MINUTES: z.coerce.number().int().min(5).max(60).default(15),
  PUBLIC_SITE_URL: z
    .string()
    .trim()
    .default('http://localhost:4200')
    .refine(
      (u) => u.startsWith('http://') || u.startsWith('https://'),
      'PUBLIC_SITE_URL must start with http:// or https://'
    ),
  TRUST_PROXY: z
    .enum(['true', 'false', '1', '0'])
    .default('false')
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:');
  for (const issue of parsed.error.issues) {
    console.error(`- ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

/**
 * Validated, immutable application configuration object.
 * @type {{
 *   nodeEnv: 'development' | 'test' | 'production',
 *   port: number,
 *   mongodbUri: string,
 *   corsOrigins: string[],
 *   requestBodyLimit: string,
 *   jwtAccessSecret: string,
 *   jwtAccessExpiresIn: string,
 *   jwtIssuer: string,
 *   jwtAudience: string,
 *   refreshTokenTtlDays: number,
 *   passwordResetTtlMinutes: number,
 *   publicSiteUrl: string,
 *   trustProxy: boolean
 * }}
 */
export const env = Object.freeze({
  nodeEnv: parsed.data.NODE_ENV,
  port: parsed.data.PORT,
  mongodbUri: parsed.data.MONGODB_URI,
  corsOrigins: parsed.data.CORS_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  requestBodyLimit: parsed.data.REQUEST_BODY_LIMIT,
  jwtAccessSecret: parsed.data.JWT_ACCESS_SECRET,
  jwtAccessExpiresIn: parsed.data.JWT_ACCESS_EXPIRES_IN,
  jwtIssuer: parsed.data.JWT_ISSUER,
  jwtAudience: parsed.data.JWT_AUDIENCE,
  refreshTokenTtlDays: parsed.data.REFRESH_TOKEN_TTL_DAYS,
  passwordResetTtlMinutes: parsed.data.PASSWORD_RESET_TTL_MINUTES,
  publicSiteUrl: parsed.data.PUBLIC_SITE_URL.replace(/\/+$/, ''),
  trustProxy: parsed.data.TRUST_PROXY === 'true' || parsed.data.TRUST_PROXY === '1'
});

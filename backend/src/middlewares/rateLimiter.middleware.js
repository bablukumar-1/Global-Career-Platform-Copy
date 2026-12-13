import rateLimit from 'express-rate-limit';

/**
 * Standard JSON 429 handler for rate-limited endpoints.
 *
 * @param {import('express').Request} _req
 * @param {import('express').Response} res
 * @returns {void}
 */
function rateLimitHandler(_req, res) {
  res.status(429).json({
    success: false,
    error: {
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'Too many requests. Please try again later.'
    }
  });
}

/**
 * Creates a login rate-limiter middleware.
 *
 * @param {{ windowMs?: number, max?: number }} [options]
 * @returns {import('express').RequestHandler}
 */
export function createLoginRateLimiter(options = {}) {
  return rateLimit({
    windowMs: options.windowMs ?? 15 * 60 * 1000,
    max: options.max ?? 10,
    standardHeaders: true,
    legacyHeaders: false,
    handler: rateLimitHandler
  });
}

/**
 * Rate limiter for general auth mutations (register, forgot-password, reset-password, refresh).
 *
 * @param {{ windowMs?: number, max?: number }} [options]
 * @returns {import('express').RequestHandler}
 */
export function createAuthRateLimiter(options = {}) {
  return rateLimit({
    windowMs: options.windowMs ?? 15 * 60 * 1000,
    max: options.max ?? 30,
    standardHeaders: true,
    legacyHeaders: false,
    handler: rateLimitHandler
  });
}

/**
 * Rate limiter for user-initiated content creation/submission endpoints (e.g. project posting).
 *
 * @param {{ windowMs?: number, max?: number }} [options]
 * @returns {import('express').RequestHandler}
 */
export function createContentMutationRateLimiter(options = {}) {
  return rateLimit({
    windowMs: options.windowMs ?? 15 * 60 * 1000,
    max: options.max ?? 40,
    standardHeaders: true,
    legacyHeaders: false,
    handler: rateLimitHandler
  });
}

/**
 * Rate limiter for first-party analytics ingestion (`POST /api/v1/analytics/events`).
 *
 * @param {{ windowMs?: number, max?: number }} [options]
 * @returns {import('express').RequestHandler}
 */
export function createAnalyticsIngestRateLimiter(options = {}) {
  return rateLimit({
    windowMs: options.windowMs ?? 60 * 1000,
    max: options.max ?? 120,
    standardHeaders: true,
    legacyHeaders: false,
    handler: rateLimitHandler
  });
}

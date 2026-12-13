/**
 * @fileoverview Safe HTTP caching middleware for Phase 7.
 * Never caches personalized or authenticated responses (`Authorization` header or `req.user`).
 */

/**
 * Sets `Cache-Control: public, max-age=<seconds>` for anonymous `GET` requests,
 * or `Cache-Control: private, no-store` when `Authorization` / `req.user` is present.
 *
 * @param {number} [maxAgeSeconds=60]
 * @returns {import('express').RequestHandler}
 */
export function publicCache(maxAgeSeconds = 60) {
  return (req, res, next) => {
    if (req.method !== 'GET' || req.headers.authorization || req.user) {
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('Vary', 'Authorization');
      next();
      return;
    }

    res.setHeader(
      'Cache-Control',
      `public, max-age=${maxAgeSeconds}, stale-while-revalidate=${maxAgeSeconds}`
    );
    res.setHeader('Vary', 'Authorization');
    next();
  };
}

/**
 * Explicitly disables caching on authenticated/private endpoints.
 *
 * @returns {import('express').RequestHandler}
 */
export function privateNoStore() {
  return (_req, res, next) => {
    res.setHeader('Cache-Control', 'private, no-store');
    next();
  };
}

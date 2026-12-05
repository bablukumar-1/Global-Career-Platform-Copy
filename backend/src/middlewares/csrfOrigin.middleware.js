import { env } from '../config/env.js';
import { AppError } from '../utils/appError.js';

/**
 * Verifies Origin / Referer headers on cookie-authenticated endpoints (`/auth/refresh`, `/auth/logout`)
 * as defense-in-depth alongside `SameSite=Strict` cookies.
 * Allows requests without an Origin/Referer only in non-browser/test clients when no Origin is sent,
 * while strictly rejecting any mismatched Origin or Referer.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} _res
 * @param {import('express').NextFunction} next
 * @returns {void}
 */
export function verifyAllowedOrigin(req, _res, next) {
  const origin = req.headers.origin;
  const referer = req.headers.referer;

  if (origin) {
    if (!env.corsOrigins.includes(origin)) {
      next(new AppError('Origin not allowed', 403, 'CSRF_ORIGIN_FORBIDDEN'));
      return;
    }
    next();
    return;
  }

  if (referer) {
    try {
      const refOrigin = new URL(referer).origin;
      if (!env.corsOrigins.includes(refOrigin)) {
        next(new AppError('Referer origin not allowed', 403, 'CSRF_ORIGIN_FORBIDDEN'));
        return;
      }
    } catch {
      next(new AppError('Invalid Referer header', 403, 'CSRF_ORIGIN_FORBIDDEN'));
      return;
    }
  }

  next();
}

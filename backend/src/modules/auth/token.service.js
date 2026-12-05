import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';

export const REFRESH_COOKIE_NAME = 'gljf_refresh_token';

/**
 * Signs a short-lived JWT access token for an authenticated user.
 *
 * @param {{ id: string, roleCode: string }} user - Minimal subject claims.
 * @returns {string}
 */
export function signAccessToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      role: user.roleCode,
      type: 'access'
    },
    env.jwtAccessSecret,
    {
      expiresIn: env.jwtAccessExpiresIn,
      issuer: env.jwtIssuer,
      audience: env.jwtAudience
    }
  );
}

/**
 * Verifies a JWT access token signature, expiry, issuer, and audience.
 *
 * @param {string} token - Raw Bearer JWT.
 * @returns {{ sub: string, role: string, type: string, iat: number, exp: number }}
 * @throws {Error} When token is invalid or expired.
 */
export function verifyAccessToken(token) {
  const payload = jwt.verify(token, env.jwtAccessSecret, {
    issuer: env.jwtIssuer,
    audience: env.jwtAudience
  });
  if (!payload || typeof payload !== 'object' || payload.type !== 'access' || !payload.sub) {
    throw new Error('Invalid access token claims');
  }
  return /** @type {{ sub: string, role: string, type: string, iat: number, exp: number }} */ (payload);
}

/**
 * Generates a cryptographically secure random opaque token (hex).
 *
 * @param {number} [bytes=48] - Number of random bytes.
 * @returns {string}
 */
export function generateOpaqueToken(bytes = 48) {
  return crypto.randomBytes(bytes).toString('hex');
}

/**
 * Computes a SHA-256 hex digest of a raw token for safe database storage.
 *
 * @param {string} rawToken - Raw opaque token.
 * @returns {string}
 */
export function hashToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

/**
 * Builds secure cookie options for the HttpOnly refresh token cookie.
 *
 * @param {import('express').Request} [req] - Express request to detect HTTPS behind proxy.
 * @returns {import('express').CookieOptions}
 */
export function getRefreshCookieOptions(req) {
  const isHttps =
    env.nodeEnv === 'production' ||
    Boolean(req?.secure) ||
    req?.headers?.['x-forwarded-proto'] === 'https';

  return {
    httpOnly: true,
    secure: isHttps,
    sameSite: 'strict',
    path: '/api/v1/auth',
    maxAge: env.refreshTokenTtlDays * 24 * 60 * 60 * 1000
  };
}

/**
 * Sets the rotating refresh token in an HttpOnly, SameSite=Strict cookie.
 *
 * @param {import('express').Request} req - Express request.
 * @param {import('express').Response} res - Express response.
 * @param {string} rawRefreshToken - Raw refresh token.
 * @returns {void}
 */
export function setRefreshCookie(req, res, rawRefreshToken) {
  res.cookie(REFRESH_COOKIE_NAME, rawRefreshToken, getRefreshCookieOptions(req));
}

/**
 * Clears the refresh token cookie.
 *
 * @param {import('express').Request} req - Express request.
 * @param {import('express').Response} res - Express response.
 * @returns {void}
 */
export function clearRefreshCookie(req, res) {
  const opts = getRefreshCookieOptions(req);
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: opts.httpOnly,
    secure: opts.secure,
    sameSite: opts.sameSite,
    path: opts.path
  });
}

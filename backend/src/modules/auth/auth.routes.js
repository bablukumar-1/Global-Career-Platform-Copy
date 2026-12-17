import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { verifyAllowedOrigin } from '../../middlewares/csrfOrigin.middleware.js';
import {
  createAuthRateLimiter,
  createLoginRateLimiter
} from '../../middlewares/rateLimiter.middleware.js';
import { validateRequest } from '../../middlewares/validateRequest.js';
import {
  changePasswordHandler,
  forgotPasswordHandler,
  loginHandler,
  logoutHandler,
  refreshHandler,
  registerHandler,
  resetPasswordHandler
} from './auth.controller.js';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema
} from './auth.validation.js';

/**
 * Creates the `/api/v1/auth` router with configurable rate limiters.
 *
 * @param {{ loginMax?: number, authMax?: number }} [rateLimitConfig]
 * @returns {import('express').Router}
 */
export function createAuthRouter(rateLimitConfig = {}) {
  const router = Router();

  const loginLimiter = createLoginRateLimiter({ max: rateLimitConfig.loginMax });
  const authLimiter = createAuthRateLimiter({ max: rateLimitConfig.authMax });

  router.post('/register', authLimiter, validateRequest({ body: registerSchema }), registerHandler);
  router.post('/login', loginLimiter, validateRequest({ body: loginSchema }), loginHandler);
  router.post('/refresh', authLimiter, verifyAllowedOrigin, refreshHandler);
  router.post('/logout', verifyAllowedOrigin, logoutHandler);
  router.post(
    '/forgot-password',
    authLimiter,
    validateRequest({ body: forgotPasswordSchema }),
    forgotPasswordHandler
  );
  router.post(
    '/reset-password',
    authLimiter,
    validateRequest({ body: resetPasswordSchema }),
    resetPasswordHandler
  );
  router.post(
    '/change-password',
    authenticate,
    validateRequest({ body: changePasswordSchema }),
    changePasswordHandler
  );

  return router;
}

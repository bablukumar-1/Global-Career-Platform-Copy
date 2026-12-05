import { Router } from 'express';
import { createAuthRouter } from '../modules/auth/auth.routes.js';
import ownerRoutes from '../modules/owner/owner.routes.js';
import meRoutes from '../modules/users/me.routes.js';
import healthRoutes from './health.routes.js';

/**
 * Builds the `/api/v1` router.
 *
 * @param {{ rateLimitConfig?: { loginMax?: number, authMax?: number } }} [options]
 * @returns {import('express').Router}
 */
export function createApiV1Router(options = {}) {
  const apiV1Router = Router();

  apiV1Router.use(healthRoutes);
  apiV1Router.use('/auth', createAuthRouter(options.rateLimitConfig));
  apiV1Router.use('/me', meRoutes);
  apiV1Router.use('/owner', ownerRoutes);

  return apiV1Router;
}

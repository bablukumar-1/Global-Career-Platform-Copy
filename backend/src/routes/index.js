import { Router } from 'express';
import { createAuthRouter } from '../modules/auth/auth.routes.js';
import alertsRoutes from '../modules/alerts/alerts.routes.js';
import freelanceRoutes from '../modules/freelance/freelance.routes.js';
import govRoutes from '../modules/gov/gov.routes.js';
import jobsRoutes from '../modules/jobs/jobs.routes.js';
import locationsRoutes from '../modules/locations/locations.routes.js';
import notificationsRoutes from '../modules/notifications/notifications.routes.js';
import ownerRoutes from '../modules/owner/owner.routes.js';
import portalsRoutes from '../modules/portals/portals.routes.js';
import savedItemsRoutes from '../modules/saved-items/savedItems.routes.js';
import searchRoutes from '../modules/search/search.routes.js';
import categoriesRoutes from '../modules/taxonomy/categories.routes.js';
import skillsRoutes from '../modules/taxonomy/skills.routes.js';
import adminUsersRoutes from '../modules/users/adminUsers.routes.js';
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
  apiV1Router.use('/portals', portalsRoutes);
  apiV1Router.use('/admin/users', adminUsersRoutes);
  apiV1Router.use('/gov', govRoutes);
  apiV1Router.use('/jobs', jobsRoutes);
  apiV1Router.use('/freelance', freelanceRoutes);
  apiV1Router.use('/notifications', notificationsRoutes);
  apiV1Router.use('/alerts', alertsRoutes);
  apiV1Router.use('/saved-items', savedItemsRoutes);
  apiV1Router.use('/search', searchRoutes);
  apiV1Router.use('/locations', locationsRoutes);
  apiV1Router.use('/categories', categoriesRoutes);
  apiV1Router.use('/skills', skillsRoutes);

  return apiV1Router;
}

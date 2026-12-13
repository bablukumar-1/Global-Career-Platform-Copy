import { Router } from 'express';
import { privateNoStore, publicCache } from '../middlewares/cacheControl.middleware.js';
import { validateRequest } from '../middlewares/validateRequest.js';
import { createAuthRouter } from '../modules/auth/auth.routes.js';
import alertsRoutes from '../modules/alerts/alerts.routes.js';
import analyticsRoutes from '../modules/analytics/analytics.routes.js';
import blogRoutes from '../modules/blog/blog.routes.js';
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
import supportRoutes from '../modules/support/support.routes.js';
import toolsRoutes from '../modules/tools/tools.routes.js';
import { listingLifecycleQuerySchema, listingSeoLifecycleHandler } from '../modules/seo/seo.controller.js';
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

  apiV1Router.use((_req, res, next) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    next();
  });

  apiV1Router.use(healthRoutes);
  apiV1Router.get('/seo/listing-status', validateRequest(listingLifecycleQuerySchema), listingSeoLifecycleHandler);
  apiV1Router.use('/auth', privateNoStore(), createAuthRouter(options.rateLimitConfig));
  apiV1Router.use('/me', privateNoStore(), meRoutes);
  apiV1Router.use('/owner', privateNoStore(), ownerRoutes);
  apiV1Router.use('/portals', publicCache(60), portalsRoutes);
  apiV1Router.use('/admin/users', privateNoStore(), adminUsersRoutes);
  apiV1Router.use('/gov', govRoutes);
  apiV1Router.use('/jobs', jobsRoutes);
  apiV1Router.use('/freelance', freelanceRoutes);
  apiV1Router.use('/notifications', privateNoStore(), notificationsRoutes);
  apiV1Router.use('/alerts', alertsRoutes);
  apiV1Router.use('/analytics', privateNoStore(), analyticsRoutes);
  apiV1Router.use('/saved-items', privateNoStore(), savedItemsRoutes);
  apiV1Router.use('/search', searchRoutes);
  apiV1Router.use('/locations', publicCache(120), locationsRoutes);
  apiV1Router.use('/categories', publicCache(120), categoriesRoutes);
  apiV1Router.use('/skills', publicCache(120), skillsRoutes);
  apiV1Router.use('/tools', toolsRoutes);
  apiV1Router.use('/blog', blogRoutes);
  apiV1Router.use('/support', privateNoStore(), supportRoutes);

  return apiV1Router;
}

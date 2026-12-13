/**
 * @fileoverview Express routes for Phase 6 Analytics (`/api/v1/analytics`).
 */

import { Router } from 'express';
import { authenticate, optionalAuthenticate } from '../../middlewares/auth.middleware.js';
import { createAnalyticsIngestRateLimiter } from '../../middlewares/rateLimiter.middleware.js';
import { authorizePermission, requireOwner } from '../../middlewares/rbac.middleware.js';
import { validateRequest } from '../../middlewares/validateRequest.js';
import {
  exportAnalyticsReportHandler,
  getAnalyticsSummaryHandler,
  getAnalyticsTrendsHandler,
  getCountryAnalyticsHandler,
  getFreelancePortalAnalyticsHandler,
  getGovPortalAnalyticsHandler,
  getPrivateJobsAnalyticsHandler,
  getSearchAnalyticsHandler,
  getToolsAndBlogAnalyticsHandler,
  ingestAnalyticsEventsHandler
} from './analytics.controller.js';
import {
  analyticsExportQuerySchema,
  analyticsFilterQuerySchema,
  ingestAnalyticsEventsSchema
} from './analytics.validation.js';

const router = Router();
const ingestLimiter = createAnalyticsIngestRateLimiter();

router.post(
  '/events',
  ingestLimiter,
  optionalAuthenticate,
  validateRequest(ingestAnalyticsEventsSchema),
  ingestAnalyticsEventsHandler
);

router.get(
  '/summary',
  authenticate,
  authorizePermission('analytics:read'),
  validateRequest(analyticsFilterQuerySchema),
  getAnalyticsSummaryHandler
);

router.get(
  '/trends',
  authenticate,
  authorizePermission('analytics:read'),
  validateRequest(analyticsFilterQuerySchema),
  getAnalyticsTrendsHandler
);

router.get(
  '/portals/gov',
  authenticate,
  authorizePermission('analytics:read'),
  validateRequest(analyticsFilterQuerySchema),
  getGovPortalAnalyticsHandler
);

router.get(
  '/portals/private-jobs',
  authenticate,
  authorizePermission('analytics:read'),
  validateRequest(analyticsFilterQuerySchema),
  getPrivateJobsAnalyticsHandler
);

router.get(
  '/portals/freelance',
  authenticate,
  authorizePermission('analytics:read'),
  validateRequest(analyticsFilterQuerySchema),
  getFreelancePortalAnalyticsHandler
);

router.get(
  '/portals/tools-blog',
  authenticate,
  authorizePermission('analytics:read'),
  validateRequest(analyticsFilterQuerySchema),
  getToolsAndBlogAnalyticsHandler
);

router.get(
  '/countries',
  authenticate,
  authorizePermission('analytics:read'),
  validateRequest(analyticsFilterQuerySchema),
  getCountryAnalyticsHandler
);

router.get(
  '/searches',
  authenticate,
  authorizePermission('analytics:read'),
  validateRequest(analyticsFilterQuerySchema),
  getSearchAnalyticsHandler
);

router.get(
  '/export',
  authenticate,
  requireOwner(),
  validateRequest(analyticsExportQuerySchema),
  exportAnalyticsReportHandler
);

export default router;

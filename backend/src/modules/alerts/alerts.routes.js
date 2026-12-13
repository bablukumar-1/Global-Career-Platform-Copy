import { Router } from 'express';
import { authenticate, optionalAuthenticate } from '../../middlewares/auth.middleware.js';
import { authorizePermission } from '../../middlewares/rbac.middleware.js';
import { validateRequest } from '../../middlewares/validateRequest.js';
import {
  createAdminAlertHandler,
  getAdminAlertDetailHandler,
  getAlertPreferencesHandler,
  getAlertsHubHandler,
  getTickerAlertsHandler,
  listAdminAlertsHandler,
  lookupAlertTargetsHandler,
  pinAdminAlertHandler,
  toggleAdminAlertStatusHandler,
  toggleAlertStatusHandler,
  unsubscribeAlertDigestHandler,
  updateAdminAlertHandler,
  upsertAlertPreferencesHandler
} from './alerts.controller.js';
import {
  adminAlertsQuerySchema,
  alertIdParamSchema,
  alertsHubQuerySchema,
  createAdminAlertSchema,
  digestUnsubscribeQuerySchema,
  lookupAlertTargetsQuerySchema,
  pinAdminAlertSchema,
  tickerQuerySchema,
  toggleAdminAlertStatusSchema,
  toggleAlertStatusSchema,
  updateAdminAlertSchema,
  upsertAlertPreferencesSchema
} from './alerts.validation.js';

const router = Router();

// Public ticker & alerts hub endpoints (published, non-expired listings only)
router.get('/ticker', validateRequest({ query: tickerQuerySchema }), getTickerAlertsHandler);
router.get(
  '/hub',
  optionalAuthenticate,
  validateRequest({ query: alertsHubQuerySchema }),
  getAlertsHubHandler
);

// Authenticated user's own alert preferences
router.get('/preferences', authenticate, getAlertPreferencesHandler);
router.get(
  '/digest/unsubscribe',
  validateRequest({ query: digestUnsubscribeQuerySchema }),
  unsubscribeAlertDigestHandler
);
router.post(
  '/digest/unsubscribe',
  validateRequest({ body: digestUnsubscribeQuerySchema }),
  unsubscribeAlertDigestHandler
);
router.put(
  '/preferences',
  authenticate,
  validateRequest({ body: upsertAlertPreferencesSchema }),
  upsertAlertPreferencesHandler
);
router.patch(
  '/preferences/status',
  authenticate,
  validateRequest({ body: toggleAlertStatusSchema }),
  toggleAlertStatusHandler
);

// Owner/Admin Alerts Console (individual permission enforcement)
router.get(
  '/admin',
  authenticate,
  authorizePermission('alerts:read'),
  validateRequest({ query: adminAlertsQuerySchema }),
  listAdminAlertsHandler
);
router.get(
  '/admin/lookup-targets',
  authenticate,
  authorizePermission('alerts:write'),
  validateRequest({ query: lookupAlertTargetsQuerySchema }),
  lookupAlertTargetsHandler
);
router.get(
  '/admin/:id',
  authenticate,
  authorizePermission('alerts:read'),
  validateRequest({ params: alertIdParamSchema }),
  getAdminAlertDetailHandler
);
router.post(
  '/admin',
  authenticate,
  authorizePermission('alerts:write'),
  validateRequest({ body: createAdminAlertSchema }),
  createAdminAlertHandler
);
router.patch(
  '/admin/:id',
  authenticate,
  authorizePermission('alerts:write'),
  validateRequest({ params: alertIdParamSchema, body: updateAdminAlertSchema }),
  updateAdminAlertHandler
);
router.patch(
  '/admin/:id/status',
  authenticate,
  authorizePermission('alerts:write'),
  validateRequest({ params: alertIdParamSchema, body: toggleAdminAlertStatusSchema }),
  toggleAdminAlertStatusHandler
);
router.patch(
  '/admin/:id/pin',
  authenticate,
  authorizePermission('alerts:pin'),
  validateRequest({ params: alertIdParamSchema, body: pinAdminAlertSchema }),
  pinAdminAlertHandler
);

export default router;

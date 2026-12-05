import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { validateRequest } from '../../middlewares/validateRequest.js';
import {
  getAlertPreferencesHandler,
  getTickerAlertsHandler,
  toggleAlertStatusHandler,
  upsertAlertPreferencesHandler
} from './alerts.controller.js';
import {
  tickerQuerySchema,
  toggleAlertStatusSchema,
  upsertAlertPreferencesSchema
} from './alerts.validation.js';

const router = Router();

// Public ticker endpoint (published, non-expired listings only)
router.get('/ticker', validateRequest({ query: tickerQuerySchema }), getTickerAlertsHandler);

// Authenticated user's own alert preferences
router.get('/preferences', authenticate, getAlertPreferencesHandler);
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

export default router;

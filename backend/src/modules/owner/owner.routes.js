import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireOwner } from '../../middlewares/rbac.middleware.js';
import { validateRequest } from '../../middlewares/validateRequest.js';
import {
  createAdminHandler,
  listAdminsHandler,
  listAuditLogsHandler,
  revokeUserSessionsHandler,
  updateAdminPermissionsHandler
} from './owner.controller.js';
import {
  listSettingsHandler,
  updateSettingHandler
} from '../settings/settings.controller.js';
import {
  settingKeyParamSchema,
  updateSettingSchema
} from '../settings/settings.validation.js';
import {
  auditLogQuerySchema,
  createAdminSchema,
  mongoIdParamSchema,
  updateAdminPermissionsSchema
} from './owner.validation.js';

const router = Router();

router.use(authenticate, requireOwner());

router.get('/admins', listAdminsHandler);
router.post('/admins', validateRequest({ body: createAdminSchema }), createAdminHandler);
router.patch(
  '/admins/:id/permissions',
  validateRequest({ params: mongoIdParamSchema, body: updateAdminPermissionsSchema }),
  updateAdminPermissionsHandler
);
router.post(
  '/users/:id/revoke-sessions',
  validateRequest({ params: mongoIdParamSchema }),
  revokeUserSessionsHandler
);
router.get('/audit-logs', validateRequest({ query: auditLogQuerySchema }), listAuditLogsHandler);
router.get('/settings', listSettingsHandler);
router.patch(
  '/settings/:key',
  validateRequest({ params: settingKeyParamSchema, body: updateSettingSchema }),
  updateSettingHandler
);

export default router;

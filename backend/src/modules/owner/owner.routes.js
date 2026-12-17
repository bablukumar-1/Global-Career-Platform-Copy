import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireOwner } from '../../middlewares/rbac.middleware.js';
import { validateRequest } from '../../middlewares/validateRequest.js';
import {
  createAdminHandler,
  getAdminPermissionsDetailHandler,
  grantAdminPermissionsHandler,
  listAdminsHandler,
  listAuditLogsHandler,
  removeAdminPermissionHandler,
  revokeUserSessionsHandler,
  updateAdminPermissionsHandler
} from './owner.controller.js';
import { getOwnerOverviewHandler, getOwnerSystemStatusHandler } from './ownerOverview.controller.js';
import { overviewQuerySchema } from './ownerOverview.validation.js';
import {
  getOwnerNotificationDetailHandler,
  getOwnerUnreadCountHandler,
  listOwnerNotificationsHandler,
  markAllOwnerNotificationsReadHandler,
  markOwnerNotificationReadHandler
} from './ownerNotifications.controller.js';
import {
  ownerNotificationIdParamSchema,
  ownerNotificationsQuerySchema
} from './ownerNotifications.validation.js';
import {
  getOwnerPortalDetailHandler,
  listOwnerPortalsHandler,
  updateOwnerPortalStatusHandler
} from '../portals/portals.controller.js';
import {
  portalCodeParamSchema,
  updatePortalStatusSchema
} from '../portals/portals.validation.js';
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
  deleteAdminPermissionBodySchema,
  deleteAdminPermissionParamsSchema,
  grantAdminPermissionsSchema,
  mongoIdParamSchema,
  updateAdminPermissionsSchema
} from './owner.validation.js';

const router = Router();

router.use(authenticate, requireOwner());

router.get('/overview', validateRequest({ query: overviewQuerySchema }), getOwnerOverviewHandler);
router.get('/system-status', getOwnerSystemStatusHandler);
router.get('/notifications/unread-count', getOwnerUnreadCountHandler);
router.get(
  '/notifications',
  validateRequest({ query: ownerNotificationsQuerySchema }),
  listOwnerNotificationsHandler
);
router.patch('/notifications/read-all', markAllOwnerNotificationsReadHandler);
router.get(
  '/notifications/:id',
  validateRequest({ params: ownerNotificationIdParamSchema }),
  getOwnerNotificationDetailHandler
);
router.patch(
  '/notifications/:id/read',
  validateRequest({ params: ownerNotificationIdParamSchema }),
  markOwnerNotificationReadHandler
);
router.get('/portals', listOwnerPortalsHandler);
router.get(
  '/portals/:code',
  validateRequest({ params: portalCodeParamSchema }),
  getOwnerPortalDetailHandler
);
router.patch(
  '/portals/:code/status',
  validateRequest({ params: portalCodeParamSchema, body: updatePortalStatusSchema }),
  updateOwnerPortalStatusHandler
);
router.get('/admins', listAdminsHandler);
router.post('/admins', validateRequest({ body: createAdminSchema }), createAdminHandler);
router.get(
  '/admins/:id/permissions',
  validateRequest({ params: mongoIdParamSchema }),
  getAdminPermissionsDetailHandler
);
router.post(
  '/admins/:id/permissions/grant',
  validateRequest({ params: mongoIdParamSchema, body: grantAdminPermissionsSchema }),
  grantAdminPermissionsHandler
);
router.patch(
  '/admins/:id/permissions',
  validateRequest({ params: mongoIdParamSchema, body: updateAdminPermissionsSchema }),
  updateAdminPermissionsHandler
);
router.delete(
  '/admins/:id/permissions/:permission',
  validateRequest({
    params: deleteAdminPermissionParamsSchema,
    body: deleteAdminPermissionBodySchema.optional()
  }),
  removeAdminPermissionHandler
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

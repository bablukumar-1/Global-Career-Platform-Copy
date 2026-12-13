/**
 * @fileoverview Express router for user-facing In-App Notifications (`/api/v1/notifications`).
 */

import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { validateRequest } from '../../middlewares/validateRequest.js';
import {
  getUnreadNotificationCountHandler,
  listUserNotificationsHandler,
  markAllNotificationsReadHandler,
  markNotificationReadHandler
} from './notifications.controller.js';
import {
  listNotificationsQuerySchema,
  notificationIdParamSchema
} from './notifications.validation.js';

const router = Router();

router.use(authenticate);

router.get('/unread-count', getUnreadNotificationCountHandler);
router.patch('/read-all', markAllNotificationsReadHandler);
router.get('/', validateRequest({ query: listNotificationsQuerySchema }), listUserNotificationsHandler);
router.patch(
  '/:id/read',
  validateRequest({ params: notificationIdParamSchema }),
  markNotificationReadHandler
);

export default router;

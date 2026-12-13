/**
 * @fileoverview Express route handlers for user-facing In-App Notifications (`/api/v1/notifications`).
 */

import {
  getUnreadNotificationCount,
  listUserNotifications,
  markAllNotificationsRead,
  markNotificationRead
} from './notifications.service.js';

/**
 * GET /api/v1/notifications
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function listUserNotificationsHandler(req, res, next) {
  try {
    const result = await listUserNotifications(req.user.id, req.query);
    return res.status(200).json({
      success: true,
      data: { items: result.items, unreadCount: result.unreadCount },
      meta: result.meta
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/v1/notifications/unread-count
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function getUnreadNotificationCountHandler(req, res, next) {
  try {
    const data = await getUnreadNotificationCount(req.user.id);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/v1/notifications/:id/read
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function markNotificationReadHandler(req, res, next) {
  try {
    const notification = await markNotificationRead(req.params.id, req.user.id);
    return res.status(200).json({ success: true, data: { notification } });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/v1/notifications/read-all
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function markAllNotificationsReadHandler(req, res, next) {
  try {
    const data = await markAllNotificationsRead(req.user.id);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

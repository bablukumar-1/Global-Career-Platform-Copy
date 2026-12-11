/**
 * @fileoverview HTTP controllers for Owner Activity Notification Center (`/api/v1/owner/notifications`).
 */

import {
  getOwnerNotificationDetail,
  getOwnerUnreadNotificationCount,
  listOwnerNotifications,
  markAllOwnerNotificationsAsRead,
  markOwnerNotificationAsRead
} from './ownerNotifications.service.js';

/**
 * GET /api/v1/owner/notifications/unread-count
 *
 * @param {import('express').Request} _req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 * @returns {Promise<void>}
 */
export async function getOwnerUnreadCountHandler(_req, res, next) {
  try {
    const unreadCount = await getOwnerUnreadNotificationCount();
    res.status(200).json({ success: true, data: { unreadCount } });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/v1/owner/notifications
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 * @returns {Promise<void>}
 */
export async function listOwnerNotificationsHandler(req, res, next) {
  try {
    const result = await listOwnerNotifications(req.query);
    res.status(200).json({
      success: true,
      data: {
        items: result.items,
        counts: result.counts
      },
      meta: result.meta
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/v1/owner/notifications/:id
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 * @returns {Promise<void>}
 */
export async function getOwnerNotificationDetailHandler(req, res, next) {
  try {
    const notification = await getOwnerNotificationDetail(req.params.id);
    res.status(200).json({ success: true, data: { notification } });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/v1/owner/notifications/read-all
 *
 * @param {import('express').Request} _req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 * @returns {Promise<void>}
 */
export async function markAllOwnerNotificationsReadHandler(_req, res, next) {
  try {
    const result = await markAllOwnerNotificationsAsRead();
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/v1/owner/notifications/:id/read
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 * @returns {Promise<void>}
 */
export async function markOwnerNotificationReadHandler(req, res, next) {
  try {
    const result = await markOwnerNotificationAsRead(req.params.id);
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

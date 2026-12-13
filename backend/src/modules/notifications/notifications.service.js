/**
 * @fileoverview Service layer for user-facing In-App Notifications (`notifications` collection, OD-19, OD-34).
 * Enforces strict user isolation, idempotent creation via `idempotencyKey`, and zero private contact leakage.
 */

import { Notification } from '../../models/notification.model.js';
import { AppError } from '../../utils/appError.js';
import { stripHtmlToText } from '../../utils/htmlSanitizer.js';

/**
 * Creates a user notification idempotently. Never throws on duplicate `idempotencyKey`.
 *
 * @param {{
 *   userId: string,
 *   roleScope?: string,
 *   type: string,
 *   title: string,
 *   message: string,
 *   actionRoute?: string | null,
 *   resourceType?: string | null,
 *   resourceId?: string | null,
 *   actorId?: string | null,
 *   idempotencyKey?: string
 * }} input
 * @param {{ session?: import('mongoose').ClientSession }} [options]
 * @returns {Promise<Record<string, any> | null>}
 */
export async function createUserNotification(input, options = {}) {
  const doc = {
    userId: input.userId,
    roleScope: input.roleScope || 'CLIENT',
    type: input.type,
    title: stripHtmlToText(input.title || '').slice(0, 140),
    message: stripHtmlToText(input.message || '').slice(0, 500),
    actionRoute: input.actionRoute ?? null,
    resourceType: input.resourceType ?? null,
    resourceId: input.resourceId ?? null,
    actorId: input.actorId ?? null,
    ...(input.idempotencyKey ? { idempotencyKey: String(input.idempotencyKey).slice(0, 180) } : {})
  };

  try {
    if (doc.idempotencyKey) {
      return await Notification.findOneAndUpdate(
        { idempotencyKey: doc.idempotencyKey },
        { $setOnInsert: doc },
        {
          upsert: true,
          new: true,
          ...(options.session ? { session: options.session } : {})
        }
      ).lean();
    }
    if (options.session) {
      const [created] = await Notification.create([doc], { session: options.session });
      return created.toObject();
    }
    const created = await Notification.create(doc);
    return created.toObject();
  } catch (err) {
    if (err?.code === 11000 && doc.idempotencyKey) {
      return Notification.findOne({ idempotencyKey: doc.idempotencyKey }).lean();
    }
    throw err;
  }
}

/**
 * Lists notifications belonging exclusively to the authenticated user.
 *
 * @param {string} userId
 * @param {{ view?: 'all' | 'unread', page?: number, limit?: number }} [filters]
 */
export async function listUserNotifications(userId, filters = {}) {
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(filters.limit) || 20));
  const skip = (page - 1) * limit;

  const query = { userId, isDeleted: false };
  if (filters.view === 'unread') {
    query.isRead = false;
  }

  const [items, total, unreadCount] = await Promise.all([
    Notification.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Notification.countDocuments(query),
    Notification.countDocuments({ userId, isDeleted: false, isRead: false })
  ]);

  return {
    items,
    unreadCount,
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
  };
}

/**
 * Returns unread notification count for the authenticated user.
 *
 * @param {string} userId
 * @returns {Promise<{ unreadCount: number }>}
 */
export async function getUnreadNotificationCount(userId) {
  const unreadCount = await Notification.countDocuments({
    userId,
    isDeleted: false,
    isRead: false
  });
  return { unreadCount };
}

/**
 * Marks a single notification as read (ownership enforced).
 *
 * @param {string} notificationId
 * @param {string} userId
 */
export async function markNotificationRead(notificationId, userId) {
  const updated = await Notification.findOneAndUpdate(
    { _id: notificationId, userId, isDeleted: false },
    { $set: { isRead: true, readAt: new Date() } },
    { new: true }
  ).lean();

  if (!updated) {
    throw new AppError('Notification not found', 404, 'NOTIFICATION_NOT_FOUND');
  }

  return updated;
}

/**
 * Marks all unread notifications for the authenticated user as read.
 *
 * @param {string} userId
 */
export async function markAllNotificationsRead(userId) {
  const result = await Notification.updateMany(
    { userId, isDeleted: false, isRead: false },
    { $set: { isRead: true, readAt: new Date() } }
  );
  return { modifiedCount: result.modifiedCount ?? 0 };
}

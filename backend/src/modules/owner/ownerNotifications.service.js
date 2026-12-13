/**
 * @fileoverview Service layer for Owner Activity Alerts & Notification Center.
 * Reuses immutable AuditLog events for ADMIN and EMPLOYER mutations while storing
 * read/unread state separately in OwnerNotification without modifying AuditLog.
 */

import { AuditLog } from '../../models/auditLog.model.js';
import { OwnerNotification } from '../../models/ownerNotification.model.js';
import { User } from '../../models/user.model.js';
import { AppError } from '../../utils/appError.js';

export const ELIGIBLE_OWNER_NOTIFICATION_ACTIONS = Object.freeze([
  // Government Portal (ADMIN)
  'GOV_POST_CREATED',
  'GOV_POST_UPDATED',
  'GOV_POST_VERIFY',
  'GOV_POST_REJECT',
  'GOV_POST_ARCHIVE',
  'GOV_POST_UNPUBLISH',
  'GOV_POST_PUBLISH',
  'SUBMIT',
  // Private Jobs & Employer (ADMIN & EMPLOYER)
  'EMPLOYER_PROFILE_CREATED',
  'EMPLOYER_PROFILE_UPDATED',
  'PRIVATE_JOB_CREATED',
  'PRIVATE_JOB_UPDATED_BY_EMPLOYER',
  'PRIVATE_JOB_ARCHIVED_BY_EMPLOYER',
  'PRIVATE_JOB_APPROVE',
  'PRIVATE_JOB_REJECT',
  'PRIVATE_JOB_VERIFY_SOURCE',
  'PRIVATE_JOB_PUBLISH',
  'PRIVATE_JOB_UNPUBLISH',
  'PRIVATE_JOB_ARCHIVE',
  'PRIVATE_JOB_APPLICATION_STATUS_UPDATED',
  'EMPLOYER_REVIEW_HIDE',
  'EMPLOYER_REVIEW_RESTORE',
  'CREATED_DRAFT',
  'CREATED_PENDING_REVIEW',
  'RESUBMITTED_PENDING_REVIEW',
  'ARCHIVED_BY_EMPLOYER',
  // User Management (ADMIN)
  'USER_SUSPENDED',
  'USER_REACTIVATED',
  // Support Inquiries (ADMIN)
  'SUPPORT_INQUIRY_UPDATED',
  // Alerts Console (ADMIN)
  'ALERT_CREATED',
  'ALERT_UPDATED',
  'ALERT_STATUS_UPDATED',
  'ALERT_PIN_UPDATED',
  // Freelancing (ADMIN)
  'FREELANCER_PROFILE_MODERATE_APPROVE',
  'FREELANCER_PROFILE_MODERATE_REJECT',
  'FREELANCER_PROFILE_MODERATE_HIDE',
  'FREELANCER_PROFILE_MODERATE_RESTORE',
  'FREELANCER_PROFILE_DELETED',
  'FREELANCE_PROJECT_MODERATE_APPROVE',
  'FREELANCE_PROJECT_MODERATE_REJECT',
  'FREELANCE_PROJECT_MODERATE_HIDE',
  'FREELANCE_PROJECT_MODERATE_RESTORE',
  'FREELANCE_PROJECT_DELETED',
  'FREELANCE_PROJECT_DISPUTE_RESOLVED',
  'FREELANCE_REVIEW_MODERATED',
  'FREELANCE_REVIEW_DELETED',
  // Career Blog CMS (ADMIN)
  'BLOG_POST_CREATED',
  'BLOG_POST_UPDATED',
  'BLOG_POST_PUBLISHED',
  'BLOG_POST_SCHEDULED',
  'BLOG_POST_ARCHIVED',
  'BLOG_POST_DELETED',
  // Locations & Taxonomy (ADMIN)
  'COUNTRY_HIERARCHY_UPDATED',
  'LOCATION_NODE_CREATED',
  'LOCATION_NODE_UPDATED',
  'CATEGORY_CREATED',
  'CATEGORY_UPDATED',
  'SKILL_CREATED',
  'SKILL_UPDATED'
]);

const ELIGIBLE_ACTION_SET = new Set(ELIGIBLE_OWNER_NOTIFICATION_ACTIONS);
const ELIGIBLE_ROLES = new Set(['ADMIN', 'EMPLOYER']);

const SENSITIVE_FIELD_SET = new Set([
  'password',
  'passwordhash',
  'token',
  'accesstoken',
  'refreshtoken',
  'refreshtokenhash',
  'tokenhash',
  'resettoken',
  'secret',
  'email',
  'phone',
  'ipaddress',
  'useragent'
]);

/**
 * Strips any sensitive or private fields from notification snapshots.
 *
 * @param {unknown} value
 * @returns {unknown}
 */
function sanitizeSnapshot(value) {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map((item) => sanitizeSnapshot(item));
  if (typeof value === 'object' && !(value instanceof Date)) {
    const out = {};
    for (const [key, val] of Object.entries(value)) {
      if (SENSITIVE_FIELD_SET.has(key.toLowerCase())) {
        continue;
      }
      out[key] = sanitizeSnapshot(val);
    }
    return out;
  }
  return value;
}

/**
 * Escapes regex special characters for safe keyword filtering.
 *
 * @param {string} value
 * @returns {string}
 */
function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Resolves portalCode and target frontend route for an eligible AuditLog event.
 *
 * @param {Record<string, any>} auditDoc
 * @returns {{ portalCode: string, targetRoute: string | null }}
 */
function resolvePortalAndRoute(auditDoc) {
  const action = String(auditDoc.action || '');
  const resourceType = String(auditDoc.resourceType || '');

  if (action.startsWith('GOV_POST') || action === 'SUBMIT' || resourceType === 'GovernmentPost') {
    return { portalCode: 'GOV', targetRoute: '/admin/gov/jobs' };
  }
  if (
    action.startsWith('PRIVATE_JOB') ||
    action.startsWith('EMPLOYER_PROFILE') ||
    action.startsWith('CREATED_') ||
    action === 'RESUBMITTED_PENDING_REVIEW' ||
    action === 'ARCHIVED_BY_EMPLOYER' ||
    resourceType === 'Job' ||
    resourceType === 'Employer' ||
    resourceType === 'JobApplication'
  ) {
    return { portalCode: 'PRIVATE', targetRoute: '/admin/private-jobs' };
  }
  if (action.startsWith('ALERT_') || resourceType === 'Alert') {
    return { portalCode: 'ALERTS', targetRoute: '/admin/alerts' };
  }
  if (action.startsWith('USER_') || resourceType === 'User') {
    return { portalCode: 'USERS', targetRoute: '/admin/users' };
  }
  if (action.includes('LOCATION') || action.includes('COUNTRY_HIERARCHY') || resourceType === 'Location') {
    return { portalCode: 'LOCATIONS', targetRoute: '/admin/locations' };
  }
  if (action.startsWith('CATEGORY_') || resourceType === 'Category') {
    return { portalCode: 'TAXONOMY', targetRoute: '/admin/categories' };
  }
  if (action.startsWith('SKILL_') || resourceType === 'Skill') {
    return { portalCode: 'TAXONOMY', targetRoute: '/admin/skills' };
  }
  return { portalCode: 'SYSTEM', targetRoute: '/admin/audit-logs' };
}

/**
 * Extracts a safe 2-letter country code from metadata or snapshots if present.
 *
 * @param {Record<string, any>} auditDoc
 * @returns {string | null}
 */
function extractCountryCode(auditDoc) {
  const candidate =
    auditDoc.metadata?.countryCode ||
    auditDoc.afterSnapshot?.countryCode ||
    auditDoc.beforeSnapshot?.countryCode ||
    null;
  if (typeof candidate === 'string' && /^[A-Za-z]{2}$/.test(candidate.trim())) {
    return candidate.trim().toUpperCase();
  }
  return null;
}

/**
 * Extracts a safe resource title/summary and optional reason from an AuditLog entry.
 *
 * @param {Record<string, any>} auditDoc
 * @returns {{ resourceTitle: string | null, reason: string | null }}
 */
function extractSummaryAndReason(auditDoc) {
  const titleCandidate =
    auditDoc.afterSnapshot?.title ||
    auditDoc.afterSnapshot?.companyName ||
    auditDoc.afterSnapshot?.name ||
    auditDoc.metadata?.title ||
    auditDoc.metadata?.slug ||
    auditDoc.beforeSnapshot?.title ||
    null;

  const reasonCandidate =
    auditDoc.metadata?.reason ||
    auditDoc.metadata?.note ||
    auditDoc.afterSnapshot?.rejectionReason ||
    null;

  return {
    resourceTitle: typeof titleCandidate === 'string' ? titleCandidate.slice(0, 220) : null,
    reason: typeof reasonCandidate === 'string' && reasonCandidate.trim()
      ? reasonCandidate.trim().slice(0, 500)
      : null
  };
}

/**
 * Creates an OwnerNotification from an eligible successful ADMIN or EMPLOYER AuditLog record.
 * Deduplicates atomically by unique `auditLogId`.
 *
 * @param {Record<string, any>} auditDoc - Newly persisted AuditLog document.
 * @param {import('mongoose').ClientSession | null} [session] - Optional active transaction session.
 * @returns {Promise<Record<string, unknown> | null>}
 */
export async function maybeCreateOwnerNotificationFromAudit(auditDoc, session = null) {
  if (
    !auditDoc ||
    auditDoc.status !== 'SUCCESS' ||
    !ELIGIBLE_ROLES.has(auditDoc.actorRole) ||
    !ELIGIBLE_ACTION_SET.has(auditDoc.action)
  ) {
    return null;
  }

  let actorName = auditDoc.actorRole === 'ADMIN' ? 'Admin' : 'Employer';
  if (auditDoc.actorId) {
    const userQuery = User.findById(auditDoc.actorId).select('fullName');
    if (session) userQuery.session(session);
    const user = await userQuery.lean();
    if (user?.fullName) {
      actorName = user.fullName;
    }
  }

  const { portalCode, targetRoute } = resolvePortalAndRoute(auditDoc);
  const countryCode = extractCountryCode(auditDoc);
  const { resourceTitle, reason } = extractSummaryAndReason(auditDoc);

  const payload = {
    auditLogId: auditDoc._id,
    actorId: auditDoc.actorId ?? null,
    actorName,
    actorRole: auditDoc.actorRole,
    action: auditDoc.action,
    portalCode,
    countryCode,
    resourceType: auditDoc.resourceType,
    resourceId: auditDoc.resourceId ?? null,
    resourceTitle,
    targetRoute,
    reason,
    beforeSnapshot: sanitizeSnapshot(auditDoc.beforeSnapshot ?? null),
    afterSnapshot: sanitizeSnapshot(auditDoc.afterSnapshot ?? null),
    isRead: false,
    readAt: null,
    occurredAt: auditDoc.createdAt || new Date()
  };

  try {
    const options = { upsert: true, new: true };
    if (session) options.session = session;
    return await OwnerNotification.findOneAndUpdate(
      { auditLogId: auditDoc._id },
      { $setOnInsert: payload },
      options
    ).lean();
  } catch (err) {
    if (err?.code === 11000) {
      return OwnerNotification.findOne({ auditLogId: auditDoc._id }).lean();
    }
    throw err;
  }
}

/**
 * Reconciles recent eligible ADMIN/EMPLOYER AuditLog records into OwnerNotification
 * if any were written before this service was active or outside the live hook.
 * Never mutates AuditLog and never overwrites existing OwnerNotification read state.
 *
 * @param {number} [limit=50]
 * @returns {Promise<number>} Number of newly synced notifications.
 */
export async function syncMissingOwnerNotificationsFromAudit(limit = 50) {
  const recentAudits = await AuditLog.find({
    actorRole: { $in: ['ADMIN', 'EMPLOYER'] },
    status: 'SUCCESS',
    action: { $in: ELIGIBLE_OWNER_NOTIFICATION_ACTIONS }
  })
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();

  if (recentAudits.length === 0) {
    return 0;
  }

  const auditIds = recentAudits.map((a) => a._id);
  const existingIds = await OwnerNotification.distinct('auditLogId', {
    auditLogId: { $in: auditIds }
  });
  const existingSet = new Set(existingIds.map((id) => id.toString()));

  let synced = 0;
  for (const audit of recentAudits) {
    if (!existingSet.has(audit._id.toString())) {
      await maybeCreateOwnerNotificationFromAudit(audit);
      synced += 1;
    }
  }
  return synced;
}

/**
 * Returns the live count of unread Owner notifications.
 *
 * @returns {Promise<number>}
 */
export async function getOwnerUnreadNotificationCount() {
  await syncMissingOwnerNotificationsFromAudit(50);
  return OwnerNotification.countDocuments({ isRead: false });
}

/**
 * Lists Owner notifications with filtering, search, pagination, and live Total/Unread counts.
 *
 * @param {Record<string, any>} filters
 * @returns {Promise<{
 *   items: Array<Record<string, unknown>>,
 *   counts: { total: number, unread: number },
 *   meta: { page: number, limit: number, total: number, totalPages: number }
 * }>}
 */
export async function listOwnerNotifications(filters = {}) {
  await syncMissingOwnerNotificationsFromAudit(50);
  const query = {};
  if (filters.view === 'unread') {
    query.isRead = false;
  }
  if (filters.actorRole) {
    query.actorRole = filters.actorRole;
  }
  if (filters.portalCode) {
    query.portalCode = filters.portalCode;
  }
  if (filters.countryCode) {
    query.countryCode = filters.countryCode;
  }
  if (filters.action) {
    query.action = filters.action;
  }
  if (filters.from || filters.to) {
    query.occurredAt = {};
    if (filters.from) query.occurredAt.$gte = new Date(filters.from);
    if (filters.to) query.occurredAt.$lte = new Date(filters.to);
  }
  if (filters.q) {
    const regex = new RegExp(escapeRegex(filters.q), 'i');
    query.$or = [
      { actorName: regex },
      { action: regex },
      { resourceTitle: regex },
      { resourceType: regex },
      { reason: regex }
    ];
  }

  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(filters.limit) || 20));
  const skip = (page - 1) * limit;

  const [items, filteredTotal, totalAll, unreadAll] = await Promise.all([
    OwnerNotification.find(query)
      .sort({ occurredAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    OwnerNotification.countDocuments(query),
    OwnerNotification.countDocuments({}),
    OwnerNotification.countDocuments({ isRead: false })
  ]);

  return {
    items,
    counts: {
      total: totalAll,
      unread: unreadAll
    },
    meta: {
      page,
      limit,
      total: filteredTotal,
      totalPages: Math.max(1, Math.ceil(filteredTotal / limit))
    }
  };
}

/**
 * Retrieves a single Owner notification by ID.
 *
 * @param {string} id
 * @returns {Promise<Record<string, unknown>>}
 * @throws {AppError} 404 NOTIFICATION_NOT_FOUND
 */
export async function getOwnerNotificationDetail(id) {
  const doc = await OwnerNotification.findById(id).lean();
  if (!doc) {
    throw new AppError('Owner notification not found', 404, 'NOTIFICATION_NOT_FOUND');
  }
  return doc;
}

/**
 * Atomically marks a single Owner notification as read and returns the updated unread count.
 *
 * @param {string} id
 * @returns {Promise<{ notification: Record<string, unknown>, unreadCount: number }>}
 * @throws {AppError} 404 NOTIFICATION_NOT_FOUND
 */
export async function markOwnerNotificationAsRead(id) {
  const now = new Date();
  const notification = await OwnerNotification.findOneAndUpdate(
    { _id: id },
    [
      {
        $set: {
          isRead: true,
          readAt: { $ifNull: ['$readAt', now] }
        }
      }
    ],
    { new: true }
  ).lean();

  if (!notification) {
    throw new AppError('Owner notification not found', 404, 'NOTIFICATION_NOT_FOUND');
  }

  const unreadCount = await OwnerNotification.countDocuments({ isRead: false });
  return { notification, unreadCount };
}

/**
 * Atomically marks all unread Owner notifications as read.
 *
 * @returns {Promise<{ modifiedCount: number, unreadCount: number }>}
 */
export async function markAllOwnerNotificationsAsRead() {
  const result = await OwnerNotification.updateMany(
    { isRead: false },
    { $set: { isRead: true, readAt: new Date() } }
  );
  return {
    modifiedCount: result.modifiedCount ?? 0,
    unreadCount: 0
  };
}

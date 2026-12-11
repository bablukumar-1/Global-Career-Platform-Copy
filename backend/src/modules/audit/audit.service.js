import { AuditLog } from '../../models/auditLog.model.js';
import { maybeCreateOwnerNotificationFromAudit } from '../owner/ownerNotifications.service.js';

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'newpassword',
  'currentpassword',
  'token',
  'accesstoken',
  'refreshtoken',
  'refreshtokenhash',
  'tokenhash',
  'resettoken',
  'secret',
  'jwt_access_secret',
  'authorization',
  'cookie'
]);

/**
 * Recursively redacts sensitive keys from audit payloads so secrets never enter `audit_logs`.
 *
 * @param {unknown} value - Input value to sanitize.
 * @returns {unknown}
 */
function redactSensitive(value) {
  if (value === null || value === undefined) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitive(item));
  }
  if (typeof value === 'object' && !(value instanceof Date)) {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (SENSITIVE_KEYS.has(k.toLowerCase())) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactSensitive(v);
      }
    }
    return out;
  }
  return value;
}

/**
 * Appends an immutable security audit record to `audit_logs`.
 *
 * @param {{
 *   actorId?: string | import('mongoose').Types.ObjectId | null,
 *   actorRole?: string,
 *   action: string,
 *   resourceType: string,
 *   resourceId?: string | null,
 *   status?: 'SUCCESS' | 'FAILURE',
 *   metadata?: Record<string, unknown>,
 *   beforeSnapshot?: Record<string, unknown> | null,
 *   afterSnapshot?: Record<string, unknown> | null,
 *   ipAddress?: string | null,
 *   userAgent?: string | null,
 *   session?: import('mongoose').ClientSession
 * }} entry - Audit event data.
 * @returns {Promise<import('mongoose').Document>}
 */
export async function createAuditLog(entry) {
  const doc = {
    actorId: entry.actorId ?? null,
    actorRole: entry.actorRole || 'ANONYMOUS',
    action: entry.action,
    resourceType: entry.resourceType,
    resourceId: entry.resourceId ?? null,
    status: entry.status || 'SUCCESS',
    metadata: redactSensitive(entry.metadata || {}),
    beforeSnapshot: redactSensitive(entry.beforeSnapshot ?? null),
    afterSnapshot: redactSensitive(entry.afterSnapshot ?? null),
    ipAddress: entry.ipAddress ?? null,
    userAgent: entry.userAgent ? String(entry.userAgent).slice(0, 512) : null
  };

  let created;
  if (entry.session) {
    const [inserted] = await AuditLog.create([doc], { session: entry.session });
    created = inserted;
  } else {
    created = await AuditLog.create(doc);
  }

  try {
    await maybeCreateOwnerNotificationFromAudit(created, entry.session ?? null);
  } catch (err) {
    console.error('OwnerNotification hook error:', err?.message || err);
  }
  return created;
}

/**
 * Read-only paginated query for `audit_logs`.
 *
 * @param {{
 *   page?: number,
 *   limit?: number,
 *   action?: string,
 *   actorId?: string,
 *   resourceType?: string
 * }} filters - Query filters and pagination options.
 * @returns {Promise<{ items: unknown[], meta: { page: number, limit: number, total: number, totalPages: number } }>}
 */
export async function queryAuditLogs(filters = {}) {
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const skip = (page - 1) * limit;

  const query = {};
  if (filters.action) {
    query.action = filters.action;
  }
  if (filters.actorId) {
    query.actorId = filters.actorId;
  }
  if (filters.resourceType) {
    query.resourceType = filters.resourceType;
  }

  const [items, total] = await Promise.all([
    AuditLog.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    AuditLog.countDocuments(query)
  ]);

  return {
    items,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit))
    }
  };
}

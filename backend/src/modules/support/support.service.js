/**
 * @fileoverview Service layer for persisted Support & Official-Source Correction Inquiries (Phase 8.3, OD-56).
 */

import sanitizeHtml from 'sanitize-html';
import { SupportInquiry } from '../../models/supportInquiry.model.js';
import { AppError } from '../../utils/appError.js';
import { createAuditLog } from '../audit/audit.service.js';
import { maybeCreateOwnerNotificationFromAudit } from '../owner/ownerNotifications.service.js';

function sanitizePlain(val) {
  return sanitizeHtml(String(val || ''), { allowedTags: [], allowedAttributes: {} })
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Persists a public/authenticated support or official-source correction inquiry.
 *
 * @param {object} input
 * @param {string | null} [submittedByUserId]
 * @returns {Promise<object>}
 */
export async function createSupportInquiry(input, submittedByUserId = null) {
  const doc = await SupportInquiry.create({
    name: sanitizePlain(input.name),
    email: String(input.email || '').trim().toLowerCase(),
    category: input.category,
    portalCode: input.portalCode || 'GENERAL',
    countryCode: input.countryCode || null,
    referenceUrl: input.referenceUrl || null,
    subject: sanitizePlain(input.subject),
    message: sanitizePlain(input.message),
    submittedByUserId: submittedByUserId || null,
    status: 'OPEN'
  });

  return {
    id: doc._id.toString(),
    referenceCode: `INQ-${doc._id.toString().slice(-6).toUpperCase()}`,
    status: doc.status,
    category: doc.category,
    createdAt: doc.createdAt
  };
}

/**
 * Lists SupportInquiry records for Owner/Admin triage.
 *
 * @param {{ status?: string, category?: string, page?: number, limit?: number }} query
 */
export async function listAdminSupportInquiries(query = {}) {
  const page = Number(query.page || 1);
  const limit = Number(query.limit || 20);
  const filter = { isDeleted: false };
  if (query.status) filter.status = query.status;
  if (query.category) filter.category = query.category;

  const [items, total] = await Promise.all([
    SupportInquiry.find(filter)
      .populate('handledBy', 'fullName roleCode')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    SupportInquiry.countDocuments(filter)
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

/**
 * Updates SupportInquiry status/resolutionNote and records immutable AuditLog.
 *
 * @param {string} inquiryId
 * @param {{ status: string, resolutionNote?: string }} input
 * @param {{ id: string, roleCode: string }} actor
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} [context]
 */
export async function updateAdminSupportInquiry(inquiryId, input, actor, context = {}) {
  const inquiry = await SupportInquiry.findOne({ _id: inquiryId, isDeleted: false });
  if (!inquiry) {
    throw new AppError('Support inquiry not found', 404, 'INQUIRY_NOT_FOUND');
  }

  const beforeStatus = inquiry.status;
  inquiry.status = input.status;
  if (input.resolutionNote !== undefined) {
    inquiry.resolutionNote = sanitizePlain(input.resolutionNote);
  }
  inquiry.handledBy = actor.id;
  inquiry.handledAt = new Date();
  await inquiry.save();

  const audit = await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'SUPPORT_INQUIRY_UPDATED',
    resourceType: 'SupportInquiry',
    resourceId: inquiry._id.toString(),
    beforeSnapshot: { status: beforeStatus },
    afterSnapshot: { status: inquiry.status },
    metadata: {
      category: inquiry.category,
      countryCode: inquiry.countryCode,
      reason: inquiry.resolutionNote || null
    },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });
  await maybeCreateOwnerNotificationFromAudit(audit);

  return inquiry.toObject();
}

/**
 * @fileoverview Express controllers for Support & Official-Source Correction Inquiries (Phase 8.3).
 */

import {
  createSupportInquiry,
  listAdminSupportInquiries,
  updateAdminSupportInquiry
} from './support.service.js';

export async function createSupportInquiryHandler(req, res, next) {
  try {
    const inquiry = await createSupportInquiry(req.body, req.user?.id || null);
    res.status(201).json({ success: true, data: { inquiry } });
  } catch (err) {
    next(err);
  }
}

export async function listAdminSupportInquiriesHandler(req, res, next) {
  try {
    const { items, meta } = await listAdminSupportInquiries(req.query);
    res.status(200).json({ success: true, data: { items }, meta });
  } catch (err) {
    next(err);
  }
}

export async function updateAdminSupportInquiryHandler(req, res, next) {
  try {
    const inquiry = await updateAdminSupportInquiry(req.params.id, req.body, req.user, {
      ipAddress: req.ip || null,
      userAgent: req.get('user-agent') || null
    });
    res.status(200).json({ success: true, data: { inquiry } });
  } catch (err) {
    next(err);
  }
}

/**
 * @fileoverview Express router for Support & Official-Source Correction Inquiries (Phase 8.3).
 */

import { Router } from 'express';
import { authenticate, optionalAuthenticate } from '../../middlewares/auth.middleware.js';
import { createAuthRateLimiter } from '../../middlewares/rateLimiter.middleware.js';
import { requireRole } from '../../middlewares/rbac.middleware.js';
import { validateRequest } from '../../middlewares/validateRequest.js';
import { ROLES } from '../rbac/rbac.constants.js';
import {
  createSupportInquiryHandler,
  listAdminSupportInquiriesHandler,
  updateAdminSupportInquiryHandler
} from './support.controller.js';
import {
  createSupportInquirySchema,
  inquiryIdParamSchema,
  listAdminSupportInquiriesQuerySchema,
  updateAdminSupportInquirySchema
} from './support.validation.js';

const router = Router();

router.post(
  '/inquiries',
  createAuthRateLimiter(20),
  optionalAuthenticate,
  validateRequest({ body: createSupportInquirySchema }),
  createSupportInquiryHandler
);

router.get(
  '/admin/inquiries',
  authenticate,
  requireRole([ROLES.OWNER, ROLES.ADMIN]),
  validateRequest({ query: listAdminSupportInquiriesQuerySchema }),
  listAdminSupportInquiriesHandler
);

router.patch(
  '/admin/inquiries/:id',
  authenticate,
  requireRole([ROLES.OWNER, ROLES.ADMIN]),
  validateRequest({ params: inquiryIdParamSchema, body: updateAdminSupportInquirySchema }),
  updateAdminSupportInquiryHandler
);

export default router;

/**
 * @fileoverview Express routes for Phase 5.2 Career Tools & Structured Resume Builder (`/api/v1/tools`).
 */

import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { createContentMutationRateLimiter } from '../../middlewares/rateLimiter.middleware.js';
import { validateRequest } from '../../middlewares/validateRequest.js';
import { requirePortalEnabled } from '../portals/portals.service.js';
import {
  createUserResumeHandler,
  deleteUserResumeHandler,
  duplicateUserResumeHandler,
  getUserResumeHandler,
  listUserResumesHandler,
  setDefaultUserResumeHandler,
  updateUserResumeHandler
} from './resumes.controller.js';
import { resumeIdParamSchema, upsertResumeSchema } from './resumes.validation.js';

const router = Router();
const resumeMutationLimiter = createContentMutationRateLimiter({ max: 60 });

router.get('/resumes', requirePortalEnabled('TOOLS'), authenticate, listUserResumesHandler);
router.get(
  '/resumes/:id',
  requirePortalEnabled('TOOLS'),
  authenticate,
  validateRequest({ params: resumeIdParamSchema }),
  getUserResumeHandler
);
router.post(
  '/resumes',
  requirePortalEnabled('TOOLS'),
  authenticate,
  resumeMutationLimiter,
  validateRequest({ body: upsertResumeSchema }),
  createUserResumeHandler
);
router.put(
  '/resumes/:id',
  requirePortalEnabled('TOOLS'),
  authenticate,
  resumeMutationLimiter,
  validateRequest({ params: resumeIdParamSchema, body: upsertResumeSchema }),
  updateUserResumeHandler
);
router.patch(
  '/resumes/:id/default',
  requirePortalEnabled('TOOLS'),
  authenticate,
  validateRequest({ params: resumeIdParamSchema }),
  setDefaultUserResumeHandler
);
router.post(
  '/resumes/:id/duplicate',
  requirePortalEnabled('TOOLS'),
  authenticate,
  resumeMutationLimiter,
  validateRequest({ params: resumeIdParamSchema }),
  duplicateUserResumeHandler
);
router.delete(
  '/resumes/:id',
  requirePortalEnabled('TOOLS'),
  authenticate,
  validateRequest({ params: resumeIdParamSchema }),
  deleteUserResumeHandler
);

export default router;

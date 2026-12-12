/**
 * @fileoverview Express router for Phase 4.1 Freelancer Profiles & Public Directory (`/api/v1/freelance`).
 */

import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { authorizePermission, requireRole } from '../../middlewares/rbac.middleware.js';
import { validateRequest } from '../../middlewares/validateRequest.js';
import { requirePortalEnabled } from '../portals/portals.service.js';
import { ROLES } from '../rbac/rbac.constants.js';
import {
  checkUsernameHandler,
  deleteFreelancerProfileHandler,
  getOwnFreelancerProfileHandler,
  getPublicFreelancerDetailHandler,
  listAdminFreelancerProfilesHandler,
  listPublicFreelancersHandler,
  moderateFreelancerProfileHandler,
  submitOwnProfileHandler,
  updateOwnVisibilityHandler,
  upsertOwnFreelancerProfileHandler
} from './freelance.controller.js';
import {
  listAdminFreelancersQuerySchema,
  listPublicFreelancersQuerySchema,
  moderateFreelancerProfileSchema,
  profileIdParamSchema,
  updateVisibilitySchema,
  upsertFreelancerProfileSchema,
  usernameParamSchema
} from './freelance.validation.js';

const router = Router();

// Public Freelancer Directory & Detail (gated by FREELANCE portal availability)
router.get(
  '/freelancers',
  requirePortalEnabled('FREELANCE'),
  validateRequest({ query: listPublicFreelancersQuerySchema }),
  listPublicFreelancersHandler
);
router.get(
  '/freelancers/check-username/:username',
  authenticate,
  requireRole([ROLES.FREELANCER]),
  validateRequest({ params: usernameParamSchema }),
  checkUsernameHandler
);
router.get(
  '/freelancers/:username',
  requirePortalEnabled('FREELANCE'),
  validateRequest({ params: usernameParamSchema }),
  getPublicFreelancerDetailHandler
);

// Authenticated FREELANCER Self-Service Profile Management
router.get(
  '/freelancer/profile',
  authenticate,
  requireRole([ROLES.FREELANCER]),
  getOwnFreelancerProfileHandler
);
router.put(
  '/freelancer/profile',
  authenticate,
  requireRole([ROLES.FREELANCER]),
  validateRequest({ body: upsertFreelancerProfileSchema }),
  upsertOwnFreelancerProfileHandler
);
router.patch(
  '/freelancer/profile/visibility',
  authenticate,
  requireRole([ROLES.FREELANCER]),
  validateRequest({ body: updateVisibilitySchema }),
  updateOwnVisibilityHandler
);
router.post(
  '/freelancer/profile/submit',
  authenticate,
  requireRole([ROLES.FREELANCER]),
  submitOwnProfileHandler
);

// Admin & Owner Moderation Endpoints
router.get(
  '/admin/profiles',
  authenticate,
  authorizePermission('freelance:read', 'FREELANCE'),
  validateRequest({ query: listAdminFreelancersQuerySchema }),
  listAdminFreelancerProfilesHandler
);
router.patch(
  '/admin/profiles/:id/moderate',
  authenticate,
  authorizePermission('freelance:moderate', 'FREELANCE'),
  validateRequest({ params: profileIdParamSchema, body: moderateFreelancerProfileSchema }),
  moderateFreelancerProfileHandler
);
router.delete(
  '/admin/profiles/:id',
  authenticate,
  authorizePermission('freelance:delete', 'FREELANCE'),
  validateRequest({ params: profileIdParamSchema }),
  deleteFreelancerProfileHandler
);

export default router;

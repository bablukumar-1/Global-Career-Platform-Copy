/**
 * @fileoverview Express router for Phase 4.1 Freelancer Profiles & Public Directory (`/api/v1/freelance`).
 */

import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { createContentMutationRateLimiter } from '../../middlewares/rateLimiter.middleware.js';
import { authorizePermission, requireRole } from '../../middlewares/rbac.middleware.js';
import { validateRequest } from '../../middlewares/validateRequest.js';
import { requirePortalEnabled } from '../portals/portals.service.js';
import { ROLES } from '../rbac/rbac.constants.js';
import {
  closeClientProjectHandler,
  createClientProjectHandler,
  deleteFreelanceProjectHandler,
  getClientProjectDetailHandler,
  getOwnClientProfileHandler,
  getPublicProjectDetailHandler,
  listAdminProjectsHandler,
  listClientProjectsHandler,
  listPublicProjectsHandler,
  moderateFreelanceProjectHandler,
  submitClientProjectHandler,
  updateClientProjectHandler,
  updateOwnClientProfileHandler
} from './freelanceProject.controller.js';
import {
  closeFreelanceProjectSchema,
  createFreelanceProjectSchema,
  listAdminProjectsQuerySchema,
  listClientProjectsQuerySchema,
  listPublicProjectsQuerySchema,
  moderateFreelanceProjectSchema,
  projectIdParamSchema,
  projectSlugParamSchema,
  submitFreelanceProjectSchema,
  updateFreelanceProjectSchema,
  upsertClientProfileSchema
} from './freelanceProject.validation.js';
import {
  acceptProposalHandler,
  getFreelancerProposalDetailHandler,
  listClientProjectProposalsHandler,
  listFreelancerProposalsHandler,
  rejectProposalHandler,
  reviseProposalHandler,
  shortlistProposalHandler,
  submitProposalHandler,
  withdrawProposalHandler
} from './freelanceProposal.controller.js';
import {
  clientProposalActionSchema,
  listClientProposalsQuerySchema,
  listFreelancerProposalsQuerySchema,
  proposalIdParamSchema,
  submitOrReviseProposalSchema,
  withdrawProposalSchema
} from './freelanceProposal.validation.js';
import {
  confirmProjectCancellationHandler,
  confirmProjectCompletionHandler,
  extendProjectDeadlineHandler,
  getClientOverviewHandler,
  getFreelancerOverviewHandler,
  getProjectWorkspaceHandler,
  openProjectDisputeHandler,
  postProjectProgressHandler,
  rejectProjectCompletionHandler,
  requestProjectCancellationHandler,
  requestProjectCompletionHandler,
  resolveProjectDisputeHandler
} from './freelanceWorkspace.controller.js';
import {
  confirmCancellationSchema,
  confirmCompletionSchema,
  extendDeadlineSchema,
  openDisputeSchema,
  postProgressSchema,
  rejectCompletionSchema,
  requestCancellationSchema,
  requestCompletionSchema,
  resolveDisputeSchema,
  workspaceProjectIdParamSchema
} from './freelanceWorkspace.validation.js';
import {
  deleteReviewHandler,
  editPendingReviewHandler,
  flagPublishedReviewHandler,
  getWorkspaceReviewsHandler,
  listAdminReviewsHandler,
  listPublicFreelancerReviewsHandler,
  moderateReviewHandler,
  replyToPublishedReviewHandler,
  submitProjectReviewHandler
} from './freelanceReview.controller.js';
import {
  editReviewSchema,
  flagReviewSchema,
  listAdminReviewsQuerySchema,
  listPublicReviewsQuerySchema,
  moderateReviewSchema,
  replyReviewSchema,
  reviewIdParamSchema,
  reviewProjectIdParamSchema,
  reviewUsernameParamSchema,
  submitReviewSchema
} from './freelanceReview.validation.js';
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
router.get(
  '/freelancers/:username/reviews',
  requirePortalEnabled('FREELANCE'),
  validateRequest({ params: reviewUsernameParamSchema, query: listPublicReviewsQuerySchema }),
  listPublicFreelancerReviewsHandler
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

const projectMutationLimiter = createContentMutationRateLimiter({ max: 60 });

// Phase 4.2: Public Freelance Project Discovery & Detail (gated by FREELANCE portal)
router.get(
  '/projects',
  requirePortalEnabled('FREELANCE'),
  validateRequest({ query: listPublicProjectsQuerySchema }),
  listPublicProjectsHandler
);
router.get(
  '/projects/:slug',
  requirePortalEnabled('FREELANCE'),
  validateRequest({ params: projectSlugParamSchema }),
  getPublicProjectDetailHandler
);

// Phase 4.2: Authenticated CLIENT Profile & Project Workspace
router.get(
  '/client/profile',
  authenticate,
  requireRole([ROLES.CLIENT]),
  getOwnClientProfileHandler
);
router.put(
  '/client/profile',
  authenticate,
  requireRole([ROLES.CLIENT]),
  validateRequest({ body: upsertClientProfileSchema }),
  updateOwnClientProfileHandler
);
router.get(
  '/client/projects',
  authenticate,
  requireRole([ROLES.CLIENT]),
  validateRequest({ query: listClientProjectsQuerySchema }),
  listClientProjectsHandler
);
router.get(
  '/client/projects/:id',
  authenticate,
  requireRole([ROLES.CLIENT]),
  validateRequest({ params: projectIdParamSchema }),
  getClientProjectDetailHandler
);
router.post(
  '/client/projects',
  authenticate,
  requireRole([ROLES.CLIENT]),
  projectMutationLimiter,
  validateRequest({ body: createFreelanceProjectSchema }),
  createClientProjectHandler
);
router.put(
  '/client/projects/:id',
  authenticate,
  requireRole([ROLES.CLIENT]),
  validateRequest({ params: projectIdParamSchema, body: updateFreelanceProjectSchema }),
  updateClientProjectHandler
);
router.post(
  '/client/projects/:id/submit',
  authenticate,
  requireRole([ROLES.CLIENT]),
  projectMutationLimiter,
  validateRequest({ params: projectIdParamSchema, body: submitFreelanceProjectSchema }),
  submitClientProjectHandler
);
router.patch(
  '/client/projects/:id/close',
  authenticate,
  requireRole([ROLES.CLIENT]),
  validateRequest({ params: projectIdParamSchema, body: closeFreelanceProjectSchema }),
  closeClientProjectHandler
);

// Phase 4.2: Admin & Owner Project Moderation Endpoints
router.get(
  '/admin/projects',
  authenticate,
  authorizePermission('freelance:read', 'FREELANCE'),
  validateRequest({ query: listAdminProjectsQuerySchema }),
  listAdminProjectsHandler
);
router.patch(
  '/admin/projects/:id/moderate',
  authenticate,
  authorizePermission('freelance:moderate', 'FREELANCE'),
  validateRequest({ params: projectIdParamSchema, body: moderateFreelanceProjectSchema }),
  moderateFreelanceProjectHandler
);
router.delete(
  '/admin/projects/:id',
  authenticate,
  authorizePermission('freelance:delete', 'FREELANCE'),
  validateRequest({ params: projectIdParamSchema }),
  deleteFreelanceProjectHandler
);

// Phase 4.3: Freelancer Proposal Submission, Withdrawal & Revision (OD-16, OD-27, OD-29)
router.post(
  '/projects/:id/proposals',
  authenticate,
  requireRole([ROLES.FREELANCER]),
  requirePortalEnabled('FREELANCE'),
  projectMutationLimiter,
  validateRequest({ params: projectIdParamSchema, body: submitOrReviseProposalSchema }),
  submitProposalHandler
);
router.get(
  '/freelancer/proposals',
  authenticate,
  requireRole([ROLES.FREELANCER]),
  validateRequest({ query: listFreelancerProposalsQuerySchema }),
  listFreelancerProposalsHandler
);
router.get(
  '/freelancer/proposals/:id',
  authenticate,
  requireRole([ROLES.FREELANCER]),
  validateRequest({ params: proposalIdParamSchema }),
  getFreelancerProposalDetailHandler
);
router.patch(
  '/freelancer/proposals/:id/withdraw',
  authenticate,
  requireRole([ROLES.FREELANCER]),
  validateRequest({ params: proposalIdParamSchema, body: withdrawProposalSchema }),
  withdrawProposalHandler
);
router.put(
  '/freelancer/proposals/:id/revise',
  authenticate,
  requireRole([ROLES.FREELANCER]),
  requirePortalEnabled('FREELANCE'),
  projectMutationLimiter,
  validateRequest({ params: proposalIdParamSchema, body: submitOrReviseProposalSchema }),
  reviseProposalHandler
);

// Phase 4.3: Client Proposal Inbox, Shortlist, Reject & Transactional Accept (OD-18, OD-28)
router.get(
  '/client/projects/:id/proposals',
  authenticate,
  requireRole([ROLES.CLIENT]),
  validateRequest({ params: projectIdParamSchema, query: listClientProposalsQuerySchema }),
  listClientProjectProposalsHandler
);
router.patch(
  '/client/proposals/:id/shortlist',
  authenticate,
  requireRole([ROLES.CLIENT]),
  validateRequest({ params: proposalIdParamSchema, body: clientProposalActionSchema }),
  shortlistProposalHandler
);
router.patch(
  '/client/proposals/:id/reject',
  authenticate,
  requireRole([ROLES.CLIENT]),
  validateRequest({ params: proposalIdParamSchema, body: clientProposalActionSchema }),
  rejectProposalHandler
);
router.post(
  '/client/proposals/:id/accept',
  authenticate,
  requireRole([ROLES.CLIENT]),
  validateRequest({ params: proposalIdParamSchema, body: clientProposalActionSchema }),
  acceptProposalHandler
);

// Phase 4.4: Active Project Workspace (Matched Client & Accepted Freelancer)
router.get(
  '/workspace/:projectId',
  authenticate,
  requireRole([ROLES.CLIENT, ROLES.FREELANCER]),
  validateRequest({ params: workspaceProjectIdParamSchema }),
  getProjectWorkspaceHandler
);
router.post(
  '/workspace/:projectId/progress',
  authenticate,
  requireRole([ROLES.CLIENT, ROLES.FREELANCER]),
  validateRequest({ params: workspaceProjectIdParamSchema, body: postProgressSchema }),
  postProjectProgressHandler
);
router.post(
  '/workspace/:projectId/request-completion',
  authenticate,
  requireRole([ROLES.FREELANCER]),
  validateRequest({ params: workspaceProjectIdParamSchema, body: requestCompletionSchema }),
  requestProjectCompletionHandler
);
router.post(
  '/workspace/:projectId/confirm-completion',
  authenticate,
  requireRole([ROLES.CLIENT]),
  validateRequest({ params: workspaceProjectIdParamSchema, body: confirmCompletionSchema }),
  confirmProjectCompletionHandler
);
router.post(
  '/workspace/:projectId/reject-completion',
  authenticate,
  requireRole([ROLES.CLIENT]),
  validateRequest({ params: workspaceProjectIdParamSchema, body: rejectCompletionSchema }),
  rejectProjectCompletionHandler
);
router.patch(
  '/workspace/:projectId/extend-deadline',
  authenticate,
  requireRole([ROLES.CLIENT]),
  validateRequest({ params: workspaceProjectIdParamSchema, body: extendDeadlineSchema }),
  extendProjectDeadlineHandler
);
router.post(
  '/workspace/:projectId/request-cancellation',
  authenticate,
  requireRole([ROLES.CLIENT, ROLES.FREELANCER]),
  validateRequest({ params: workspaceProjectIdParamSchema, body: requestCancellationSchema }),
  requestProjectCancellationHandler
);
router.post(
  '/workspace/:projectId/confirm-cancellation',
  authenticate,
  requireRole([ROLES.CLIENT, ROLES.FREELANCER]),
  validateRequest({ params: workspaceProjectIdParamSchema, body: confirmCancellationSchema }),
  confirmProjectCancellationHandler
);
router.post(
  '/workspace/:projectId/dispute',
  authenticate,
  requireRole([ROLES.CLIENT, ROLES.FREELANCER]),
  validateRequest({ params: workspaceProjectIdParamSchema, body: openDisputeSchema }),
  openProjectDisputeHandler
);

// Phase 4.4: Admin & Owner Dispute Resolution
router.patch(
  '/admin/projects/:projectId/resolve-dispute',
  authenticate,
  authorizePermission('freelance:moderate', 'FREELANCE'),
  validateRequest({ params: workspaceProjectIdParamSchema, body: resolveDisputeSchema }),
  resolveProjectDisputeHandler
);

// Phase 4.5: Double-Blind Ratings & Reviews
router.get(
  '/workspace/:projectId/reviews',
  authenticate,
  requireRole([ROLES.CLIENT, ROLES.FREELANCER]),
  validateRequest({ params: reviewProjectIdParamSchema }),
  getWorkspaceReviewsHandler
);
router.post(
  '/workspace/:projectId/reviews',
  authenticate,
  requireRole([ROLES.CLIENT, ROLES.FREELANCER]),
  projectMutationLimiter,
  validateRequest({ params: reviewProjectIdParamSchema, body: submitReviewSchema }),
  submitProjectReviewHandler
);
router.patch(
  '/workspace/:projectId/reviews/:reviewId',
  authenticate,
  requireRole([ROLES.CLIENT, ROLES.FREELANCER]),
  projectMutationLimiter,
  validateRequest({ params: reviewProjectIdParamSchema.merge(reviewIdParamSchema), body: editReviewSchema }),
  editPendingReviewHandler
);
router.post(
  '/reviews/:reviewId/reply',
  authenticate,
  requireRole([ROLES.CLIENT, ROLES.FREELANCER]),
  projectMutationLimiter,
  validateRequest({ params: reviewIdParamSchema, body: replyReviewSchema }),
  replyToPublishedReviewHandler
);
router.post(
  '/reviews/:reviewId/flag',
  authenticate,
  requireRole([ROLES.CLIENT, ROLES.FREELANCER]),
  projectMutationLimiter,
  validateRequest({ params: reviewIdParamSchema, body: flagReviewSchema }),
  flagPublishedReviewHandler
);
router.get(
  '/admin/reviews',
  authenticate,
  authorizePermission('freelance:read', 'FREELANCE'),
  validateRequest({ query: listAdminReviewsQuerySchema }),
  listAdminReviewsHandler
);
router.patch(
  '/admin/reviews/:reviewId/moderate',
  authenticate,
  authorizePermission('freelance:moderate', 'FREELANCE'),
  validateRequest({ params: reviewIdParamSchema, body: moderateReviewSchema }),
  moderateReviewHandler
);
router.delete(
  '/admin/reviews/:reviewId',
  authenticate,
  authorizePermission('freelance:delete', 'FREELANCE'),
  validateRequest({ params: reviewIdParamSchema }),
  deleteReviewHandler
);

// Phase 4.7: Freelancer & Client Overview Dashboards (OD-41)
router.get(
  '/freelancer/overview',
  authenticate,
  requireRole([ROLES.FREELANCER]),
  getFreelancerOverviewHandler
);
router.get(
  '/client/overview',
  authenticate,
  requireRole([ROLES.CLIENT]),
  getClientOverviewHandler
);

export default router;

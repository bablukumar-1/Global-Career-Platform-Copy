import { Router } from 'express';
import { authenticate, optionalAuthenticate } from '../../middlewares/auth.middleware.js';
import { authorizePermission, requireRole } from '../../middlewares/rbac.middleware.js';
import { validateRequest } from '../../middlewares/validateRequest.js';
import { requirePortalEnabled } from '../portals/portals.service.js';
import { ROLES } from '../rbac/rbac.constants.js';
import {
  applyInternalJobHandler,
  archiveEmployerJobHandler,
  autocompleteJobsHandler,
  createEmployerJobHandler,
  getAdminJobDetailHandler,
  getEmployerApplicantDetailHandler,
  getEmployerOverviewHandler,
  getEmployerProfileHandler,
  getPublicJobDetailHandler,
  getRecommendedJobsHandler,
  getSeekerProfileHandler,
  likeJobHandler,
  listAdminEmployersHandler,
  listAdminJobsHandler,
  listEmployerApplicantsHandler,
  listEmployerJobsHandler,
  listMyApplicationsHandler,
  listMyLikedJobsHandler,
  listPublicJobsHandler,
  recordJobApplyClickHandler,
  transitionAdminJobHandler,
  unlikeJobHandler,
  updateEmployerApplicantStatusHandler,
  updateEmployerJobHandler,
  upsertEmployerProfileHandler,
  upsertSeekerProfileHandler,
  verifyAdminEmployerHandler
} from './jobs.controller.js';
import {
  adminJobTransitionSchema,
  applicationIdParamSchema,
  autocompleteJobsQuerySchema,
  createEmployerJobSchema,
  employerVerifyParamSchema,
  internalApplySchema,
  jobIdParamSchema,
  jobSlugParamSchema,
  listAdminEmployersQuerySchema,
  listAdminJobsQuerySchema,
  listEmployerApplicantsQuerySchema,
  listPublicJobsQuerySchema,
  myApplicationsQuerySchema,
  recommendedJobsQuerySchema,
  updateApplicationStatusSchema,
  updateEmployerJobSchema,
  upsertEmployerProfileSchema,
  upsertSeekerProfileSchema,
  verifyAdminEmployerSchema
} from './jobs.validation.js';
import {
  createEmployerReviewForJobHandler,
  listAdminEmployerReviewsHandler,
  listPublicEmployerReviewsHandler,
  moderateEmployerReviewHandler,
  reportEmployerReviewHandler
} from './employerReview.controller.js';
import {
  createEmployerReviewSchema,
  employerIdParamSchema,
  moderateEmployerReviewSchema,
  reportEmployerReviewSchema,
  reviewIdParamSchema
} from './employerReview.validation.js';

const router = Router();

// Public Private Jobs endpoints
router.get(
  '/',
  requirePortalEnabled('PRIVATE'),
  validateRequest({ query: listPublicJobsQuerySchema }),
  listPublicJobsHandler
);
router.get(
  '/autocomplete',
  requirePortalEnabled('PRIVATE'),
  validateRequest({ query: autocompleteJobsQuerySchema }),
  autocompleteJobsHandler
);
router.get('/liked/mine', requirePortalEnabled('PRIVATE'), authenticate, requireRole([ROLES.CANDIDATE]), listMyLikedJobsHandler);
router.post(
  '/:id/like',
  requirePortalEnabled('PRIVATE'),
  authenticate,
  requireRole([ROLES.CANDIDATE]),
  validateRequest({ params: jobIdParamSchema }),
  likeJobHandler
);
router.delete(
  '/:id/like',
  requirePortalEnabled('PRIVATE'),
  authenticate,
  requireRole([ROLES.CANDIDATE]),
  validateRequest({ params: jobIdParamSchema }),
  unlikeJobHandler
);
router.get(
  '/detail/:slug',
  requirePortalEnabled('PRIVATE'),
  validateRequest({ params: jobSlugParamSchema }),
  getPublicJobDetailHandler
);
router.post(
  '/detail/:slug/apply-click',
  requirePortalEnabled('PRIVATE'),
  optionalAuthenticate,
  validateRequest({ params: jobSlugParamSchema }),
  recordJobApplyClickHandler
);
router.post(
  '/detail/:slug/apply',
  requirePortalEnabled('PRIVATE'),
  authenticate,
  requireRole([ROLES.CANDIDATE]),
  validateRequest({ params: jobSlugParamSchema, body: internalApplySchema }),
  applyInternalJobHandler
);

// Job Seeker Recommendations, Preferences & Applications (authenticated)
router.get(
  '/recommended',
  requirePortalEnabled('PRIVATE'),
  authenticate,
  validateRequest({ query: recommendedJobsQuerySchema }),
  getRecommendedJobsHandler
);
router.get('/seeker/profile', authenticate, requireRole([ROLES.CANDIDATE]), getSeekerProfileHandler);
router.put(
  '/seeker/profile',
  authenticate,
  requireRole([ROLES.CANDIDATE]),
  validateRequest({ body: upsertSeekerProfileSchema }),
  upsertSeekerProfileHandler
);
router.get(
  '/applications/mine',
  authenticate,
  requireRole([ROLES.CANDIDATE]),
  validateRequest({ query: myApplicationsQuerySchema }),
  listMyApplicationsHandler
);

// Verified Employer Ratings & Reviews (Phase 8.2, OD-55)
router.get(
  '/employers/:employerId/reviews',
  requirePortalEnabled('PRIVATE'),
  validateRequest({ params: employerIdParamSchema }),
  listPublicEmployerReviewsHandler
);
router.post(
  '/detail/:slug/employer-reviews',
  requirePortalEnabled('PRIVATE'),
  authenticate,
  requireRole([ROLES.CANDIDATE]),
  validateRequest({ params: jobSlugParamSchema, body: createEmployerReviewSchema }),
  createEmployerReviewForJobHandler
);
router.post(
  '/employer-reviews/:reviewId/report',
  requirePortalEnabled('PRIVATE'),
  authenticate,
  validateRequest({ params: reviewIdParamSchema, body: reportEmployerReviewSchema }),
  reportEmployerReviewHandler
);

// Employer Workspace endpoints (strictly EMPLOYER role)
router.get('/employer/profile', authenticate, requireRole([ROLES.EMPLOYER]), getEmployerProfileHandler);
router.put(
  '/employer/profile',
  authenticate,
  requireRole([ROLES.EMPLOYER]),
  validateRequest({ body: upsertEmployerProfileSchema }),
  upsertEmployerProfileHandler
);
router.get('/employer/overview', authenticate, requireRole([ROLES.EMPLOYER]), getEmployerOverviewHandler);
router.get('/employer/mine', authenticate, requireRole([ROLES.EMPLOYER]), listEmployerJobsHandler);
router.post(
  '/employer/mine',
  authenticate,
  requireRole([ROLES.EMPLOYER]),
  validateRequest({ body: createEmployerJobSchema }),
  createEmployerJobHandler
);
router.patch(
  '/employer/mine/:id',
  authenticate,
  requireRole([ROLES.EMPLOYER]),
  validateRequest({ params: jobIdParamSchema, body: updateEmployerJobSchema }),
  updateEmployerJobHandler
);
router.post(
  '/employer/mine/:id/archive',
  authenticate,
  requireRole([ROLES.EMPLOYER]),
  validateRequest({ params: jobIdParamSchema }),
  archiveEmployerJobHandler
);

router.get(
  '/employer/applicants',
  authenticate,
  requireRole([ROLES.EMPLOYER]),
  validateRequest({ query: listEmployerApplicantsQuerySchema }),
  listEmployerApplicantsHandler
);
router.get(
  '/employer/applicants/:applicationId',
  authenticate,
  requireRole([ROLES.EMPLOYER]),
  validateRequest({ params: applicationIdParamSchema }),
  getEmployerApplicantDetailHandler
);
router.patch(
  '/employer/applicants/:applicationId/status',
  authenticate,
  requireRole([ROLES.EMPLOYER]),
  validateRequest({ params: applicationIdParamSchema, body: updateApplicationStatusSchema }),
  updateEmployerApplicantStatusHandler
);

// Owner / Admin Management endpoints
router.get(
  '/admin/employers',
  authenticate,
  authorizePermission('jobs:read', { portal: 'PRIVATE' }),
  validateRequest({ query: listAdminEmployersQuerySchema }),
  listAdminEmployersHandler
);

router.post(
  '/admin/employers/:employerId/verify',
  authenticate,
  authorizePermission('jobs:moderate', { portal: 'PRIVATE' }),
  validateRequest({ params: employerVerifyParamSchema, body: verifyAdminEmployerSchema }),
  verifyAdminEmployerHandler
);

router.get(
  '/admin/list',
  authenticate,
  authorizePermission('jobs:read', { portal: 'PRIVATE' }),
  validateRequest({ query: listAdminJobsQuerySchema }),
  listAdminJobsHandler
);

router.get(
  '/admin/employer-reviews',
  authenticate,
  authorizePermission('jobs:read', { portal: 'PRIVATE' }),
  listAdminEmployerReviewsHandler
);

router.patch(
  '/admin/employer-reviews/:reviewId/moderate',
  authenticate,
  authorizePermission('jobs:moderate', { portal: 'PRIVATE' }),
  validateRequest({ params: reviewIdParamSchema, body: moderateEmployerReviewSchema }),
  moderateEmployerReviewHandler
);

router.get(
  '/admin/:id',
  authenticate,
  authorizePermission('jobs:read', { portal: 'PRIVATE' }),
  validateRequest({ params: jobIdParamSchema }),
  getAdminJobDetailHandler
);

router.post(
  '/admin/:id/status',
  authenticate,
  authorizePermission('jobs:read', { portal: 'PRIVATE' }),
  validateRequest({ params: jobIdParamSchema, body: adminJobTransitionSchema }),
  (req, res, next) => {
    const action = req.body.action;
    if (action === 'APPROVE' || action === 'REJECT' || action === 'VERIFY_SOURCE') {
      return authorizePermission('jobs:moderate', { portal: 'PRIVATE' })(req, res, next);
    }
    if (action === 'ARCHIVE') {
      return authorizePermission('jobs:delete', { portal: 'PRIVATE' })(req, res, next);
    }
    // PUBLISH / UNPUBLISH checked inside service (OWNER only)
    return next();
  },
  transitionAdminJobHandler
);

export default router;

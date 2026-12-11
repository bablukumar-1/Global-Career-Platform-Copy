import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { authorizePermission } from '../../middlewares/rbac.middleware.js';
import { validateRequest } from '../../middlewares/validateRequest.js';
import { requirePortalEnabled } from '../portals/portals.service.js';
import {
  createGovPostHandler,
  getPublicGovPostDetailHandler,
  listAdminGovPostsHandler,
  listPublicGovPostsHandler,
  transitionGovPostStatusHandler,
  updateGovPostHandler
} from './gov.controller.js';
import {
  createGovPostSchema,
  govDetailParamSchema,
  govIdParamSchema,
  listAdminGovQuerySchema,
  listPublicGovQuerySchema,
  transitionGovStatusSchema,
  updateGovPostSchema
} from './gov.validation.js';

const router = Router();

// Public Government Portal endpoints (published & non-expired only)
router.get(
  '/posts',
  requirePortalEnabled('GOV'),
  validateRequest({ query: listPublicGovQuerySchema }),
  listPublicGovPostsHandler
);
router.get(
  '/posts/:countryCode/:postType/:slug',
  requirePortalEnabled('GOV'),
  validateRequest({ params: govDetailParamSchema }),
  getPublicGovPostDetailHandler
);

// Owner / Admin Management endpoints
router.get(
  '/admin/posts',
  authenticate,
  authorizePermission('gov:read', { portal: 'GOV' }),
  validateRequest({ query: listAdminGovQuerySchema }),
  listAdminGovPostsHandler
);

router.post(
  '/admin/posts',
  authenticate,
  authorizePermission('gov:write', { portal: 'GOV', getCountry: (req) => req.body.countryCode }),
  validateRequest({ body: createGovPostSchema }),
  createGovPostHandler
);

router.patch(
  '/admin/posts/:id',
  authenticate,
  authorizePermission('gov:write', { portal: 'GOV' }),
  validateRequest({ params: govIdParamSchema, body: updateGovPostSchema }),
  updateGovPostHandler
);

router.post(
  '/admin/posts/:id/status',
  authenticate,
  authorizePermission('gov:read', { portal: 'GOV' }),
  validateRequest({ params: govIdParamSchema, body: transitionGovStatusSchema }),
  (req, res, next) => {
    const action = req.body.action;
    if (action === 'VERIFY' || action === 'REJECT') {
      return authorizePermission('gov:verify', { portal: 'GOV' })(req, res, next);
    }
    if (action === 'SUBMIT') {
      return authorizePermission('gov:write', { portal: 'GOV' })(req, res, next);
    }
    if (action === 'ARCHIVE') {
      return authorizePermission('gov:delete', { portal: 'GOV' })(req, res, next);
    }
    // PUBLISH is checked inside service (OWNER only)
    return next();
  },
  transitionGovPostStatusHandler
);

export default router;

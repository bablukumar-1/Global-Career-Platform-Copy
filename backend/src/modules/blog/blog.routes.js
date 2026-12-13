/**
 * @fileoverview Express routes for Phase 5.3 Career Blog & Admin CMS (`/api/v1/blog`).
 */

import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { createContentMutationRateLimiter } from '../../middlewares/rateLimiter.middleware.js';
import { authorizePermission } from '../../middlewares/rbac.middleware.js';
import { validateRequest } from '../../middlewares/validateRequest.js';
import { requirePortalEnabled } from '../portals/portals.service.js';
import {
  changeBlogPostStatusHandler,
  createAdminBlogPostHandler,
  deleteAdminBlogPostHandler,
  getPublicBlogPostHandler,
  listAdminBlogPostsHandler,
  listPublicBlogCategoriesHandler,
  listPublicBlogPostsHandler,
  updateAdminBlogPostHandler
} from './blog.controller.js';
import {
  blogPostIdParamSchema,
  blogSlugParamSchema,
  changeBlogStatusSchema,
  listAdminBlogQuerySchema,
  listPublicBlogQuerySchema,
  upsertBlogPostSchema
} from './blog.validation.js';

const router = Router();
const blogMutationLimiter = createContentMutationRateLimiter({ max: 60 });

// Public Blog APIs (gated by BLOG portal)
router.get('/categories', requirePortalEnabled('BLOG'), listPublicBlogCategoriesHandler);
router.get(
  '/posts',
  requirePortalEnabled('BLOG'),
  validateRequest({ query: listPublicBlogQuerySchema }),
  listPublicBlogPostsHandler
);
router.get(
  '/posts/:slug',
  requirePortalEnabled('BLOG'),
  validateRequest({ params: blogSlugParamSchema }),
  getPublicBlogPostHandler
);

// Admin/Owner Blog CMS APIs (OD-43)
router.get(
  '/admin/posts',
  authenticate,
  authorizePermission('blog:read', 'BLOG'),
  validateRequest({ query: listAdminBlogQuerySchema }),
  listAdminBlogPostsHandler
);
router.post(
  '/admin/posts',
  authenticate,
  authorizePermission('blog:write', 'BLOG'),
  blogMutationLimiter,
  validateRequest({ body: upsertBlogPostSchema }),
  createAdminBlogPostHandler
);
router.put(
  '/admin/posts/:id',
  authenticate,
  authorizePermission('blog:write', 'BLOG'),
  blogMutationLimiter,
  validateRequest({ params: blogPostIdParamSchema, body: upsertBlogPostSchema }),
  updateAdminBlogPostHandler
);
router.patch(
  '/admin/posts/:id/status',
  authenticate,
  authorizePermission('blog:publish', 'BLOG'),
  blogMutationLimiter,
  validateRequest({ params: blogPostIdParamSchema, body: changeBlogStatusSchema }),
  changeBlogPostStatusHandler
);
router.delete(
  '/admin/posts/:id',
  authenticate,
  authorizePermission('blog:delete', 'BLOG'),
  validateRequest({ params: blogPostIdParamSchema }),
  deleteAdminBlogPostHandler
);

export default router;

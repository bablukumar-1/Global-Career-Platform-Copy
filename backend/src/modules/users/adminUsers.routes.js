import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { authorizePermission } from '../../middlewares/rbac.middleware.js';
import { validateRequest } from '../../middlewares/validateRequest.js';
import {
  getManagedUserDetailHandler,
  listManagedUsersHandler,
  updateManagedUserStatusHandler
} from './adminUsers.controller.js';
import {
  listUsersQuerySchema,
  updateUserStatusSchema,
  userIdParamSchema
} from './adminUsers.validation.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  authorizePermission('users:read'),
  validateRequest({ query: listUsersQuerySchema }),
  listManagedUsersHandler
);

router.get(
  '/:id',
  authorizePermission('users:read'),
  validateRequest({ params: userIdParamSchema }),
  getManagedUserDetailHandler
);

router.patch(
  '/:id/status',
  authorizePermission('users:suspend'),
  validateRequest({ params: userIdParamSchema, body: updateUserStatusSchema }),
  updateManagedUserStatusHandler
);

export default router;

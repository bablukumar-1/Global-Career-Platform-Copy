import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { authorizePermission } from '../../middlewares/rbac.middleware.js';
import { validateRequest } from '../../middlewares/validateRequest.js';
import {
  createCategoryHandler,
  listCategoriesHandler,
  updateCategoryHandler
} from './taxonomy.controller.js';
import {
  createCategorySchema,
  idParamSchema,
  listCategoriesQuerySchema,
  updateCategorySchema
} from './taxonomy.validation.js';

const router = Router();

router.get('/', validateRequest({ query: listCategoriesQuerySchema }), listCategoriesHandler);

router.post(
  '/',
  authenticate,
  authorizePermission('taxonomy:write'),
  validateRequest({ body: createCategorySchema }),
  createCategoryHandler
);

router.patch(
  '/:id',
  authenticate,
  authorizePermission('taxonomy:write'),
  validateRequest({ params: idParamSchema, body: updateCategorySchema }),
  updateCategoryHandler
);

export default router;

import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { authorizePermission } from '../../middlewares/rbac.middleware.js';
import { validateRequest } from '../../middlewares/validateRequest.js';
import {
  createSkillHandler,
  listSkillsHandler,
  updateSkillHandler
} from './taxonomy.controller.js';
import {
  createSkillSchema,
  idParamSchema,
  listSkillsQuerySchema,
  updateSkillSchema
} from './taxonomy.validation.js';

const router = Router();

router.get('/', validateRequest({ query: listSkillsQuerySchema }), listSkillsHandler);

router.post(
  '/',
  authenticate,
  authorizePermission('taxonomy:write'),
  validateRequest({ body: createSkillSchema }),
  createSkillHandler
);

router.patch(
  '/:id',
  authenticate,
  authorizePermission('taxonomy:write'),
  validateRequest({ params: idParamSchema, body: updateSkillSchema }),
  updateSkillHandler
);

export default router;

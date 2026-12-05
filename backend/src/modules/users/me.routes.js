import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { validateRequest } from '../../middlewares/validateRequest.js';
import { getMeHandler, updateMeHandler } from './me.controller.js';
import { updateMeSchema } from './me.validation.js';

const router = Router();

router.use(authenticate);
router.get('/', getMeHandler);
router.patch('/', validateRequest({ body: updateMeSchema }), updateMeHandler);

export default router;

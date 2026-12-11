/**
 * @fileoverview Express router for `/api/v1/search`.
 */

import { Router } from 'express';
import { validateRequest } from '../../middlewares/validateRequest.js';
import { globalSearchHandler } from './search.controller.js';
import { globalSearchQuerySchema } from './search.validation.js';

const router = Router();

router.get('/', validateRequest({ query: globalSearchQuerySchema }), globalSearchHandler);

export default router;

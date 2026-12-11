/**
 * @fileoverview Express router for `/api/v1/saved-items`.
 */

import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { validateRequest } from '../../middlewares/validateRequest.js';
import {
  deleteSavedItemByIdHandler,
  deleteSavedItemByTargetHandler,
  listSavedItemIdsHandler,
  listSavedItemsHandler,
  saveItemHandler
} from './savedItems.controller.js';
import {
  listSavedItemsQuerySchema,
  savedItemIdParamSchema,
  saveItemSchema,
  unsaveByTargetQuerySchema
} from './savedItems.validation.js';

const router = Router();

router.use(authenticate);

router.get('/', validateRequest({ query: listSavedItemsQuerySchema }), listSavedItemsHandler);
router.get('/ids', listSavedItemIdsHandler);
router.post('/', validateRequest({ body: saveItemSchema }), saveItemHandler);
router.delete('/', validateRequest({ query: unsaveByTargetQuerySchema }), deleteSavedItemByTargetHandler);
router.delete('/:id', validateRequest({ params: savedItemIdParamSchema }), deleteSavedItemByIdHandler);

export default router;

import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { authorizePermission, requireOwner } from '../../middlewares/rbac.middleware.js';
import { validateRequest } from '../../middlewares/validateRequest.js';
import {
  createLocationNodeHandler,
  listCountriesHandler,
  listLocationNodesHandler,
  updateLocationNodeHandler,
  upsertCountryHierarchyHandler
} from './locations.controller.js';
import {
  countryParamSchema,
  createLocationNodeSchema,
  listLocationNodesQuerySchema,
  locationIdParamSchema,
  updateLocationNodeSchema,
  upsertCountryHierarchySchema
} from './locations.validation.js';

const router = Router();

// Public read endpoints
router.get('/countries', listCountriesHandler);
router.get(
  '/:countryCode/nodes',
  validateRequest({ params: countryParamSchema, query: listLocationNodesQuerySchema }),
  listLocationNodesHandler
);

// Owner-only hierarchy configuration
router.post(
  '/:countryCode/hierarchy',
  authenticate,
  requireOwner(),
  validateRequest({ params: countryParamSchema, body: upsertCountryHierarchySchema }),
  upsertCountryHierarchyHandler
);

// Owner or country-scoped Admin location node management
router.post(
  '/:countryCode/nodes',
  authenticate,
  authorizePermission('locations:write', { getCountry: (req) => req.params.countryCode }),
  validateRequest({ params: countryParamSchema, body: createLocationNodeSchema }),
  createLocationNodeHandler
);

router.patch(
  '/nodes/:id',
  authenticate,
  authorizePermission('locations:write'),
  validateRequest({ params: locationIdParamSchema, body: updateLocationNodeSchema }),
  updateLocationNodeHandler
);

export default router;

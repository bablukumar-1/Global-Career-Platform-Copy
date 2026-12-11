import { Router } from 'express';
import { getPublicPortalStatusesHandler } from './portals.controller.js';

const router = Router();

router.get('/status', getPublicPortalStatusesHandler);

export default router;

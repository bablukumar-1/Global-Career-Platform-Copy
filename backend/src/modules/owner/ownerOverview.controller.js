import { getOwnerPlatformOverview } from './ownerOverview.service.js';

/**
 * GET /api/v1/owner/overview
 * Returns real-time platform overview aggregations for the Owner.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 * @returns {Promise<void>}
 */
export async function getOwnerOverviewHandler(req, res, next) {
  try {
    const overview = await getOwnerPlatformOverview(req.query);
    res.status(200).json({
      success: true,
      data: overview
    });
  } catch (err) {
    next(err);
  }
}

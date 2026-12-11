/**
 * @fileoverview HTTP controller for Global Search endpoints.
 */

import { searchPlatformListings } from './search.service.js';

/**
 * Handles unified global search across published Government Posts and Private Jobs.
 *
 * @param {import('express').Request} req - Express request.
 * @param {import('express').Response} res - Express response.
 * @param {import('express').NextFunction} next - Express next middleware.
 * @returns {Promise<void>}
 */
export async function globalSearchHandler(req, res, next) {
  try {
    const result = await searchPlatformListings(req.query);
    res.status(200).json({
      success: true,
      data: {
        items: result.items,
        disabledPortals: result.disabledPortals
      },
      meta: result.meta
    });
  } catch (err) {
    next(err);
  }
}

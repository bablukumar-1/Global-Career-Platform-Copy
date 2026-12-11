/**
 * @fileoverview HTTP controllers for user Saved Items endpoints.
 */

import {
  listSavedItemIdsForUser,
  listSavedItemsForUser,
  removeSavedItemById,
  removeSavedItemByTarget,
  saveItemForUser
} from './savedItems.service.js';

/**
 * Extracts client IP and user-agent metadata for audit logging.
 *
 * @param {import('express').Request} req - Express request.
 * @returns {{ ipAddress: string | null, userAgent: string | null }}
 */
function getRequestContext(req) {
  return {
    ipAddress: req.ip || null,
    userAgent: req.get('user-agent') || null
  };
}

/**
 * Handles saving a Private Job or Government Post for the authenticated user.
 *
 * @param {import('express').Request} req - Express request.
 * @param {import('express').Response} res - Express response.
 * @param {import('express').NextFunction} next - Express next middleware.
 * @returns {Promise<void>}
 */
export async function saveItemHandler(req, res, next) {
  try {
    const result = await saveItemForUser(req.user, req.body, getRequestContext(req));
    res.status(result.alreadySaved ? 200 : 201).json({
      success: true,
      data: result
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Handles listing the authenticated user's saved items with pagination and type filtering.
 *
 * @param {import('express').Request} req - Express request.
 * @param {import('express').Response} res - Express response.
 * @param {import('express').NextFunction} next - Express next middleware.
 * @returns {Promise<void>}
 */
export async function listSavedItemsHandler(req, res, next) {
  try {
    const result = await listSavedItemsForUser(req.user.id, req.query);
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

/**
 * Handles listing only the saved item IDs for the authenticated user.
 *
 * @param {import('express').Request} req - Express request.
 * @param {import('express').Response} res - Express response.
 * @param {import('express').NextFunction} next - Express next middleware.
 * @returns {Promise<void>}
 */
export async function listSavedItemIdsHandler(req, res, next) {
  try {
    const ids = await listSavedItemIdsForUser(req.user.id);
    res.status(200).json({ success: true, data: ids });
  } catch (err) {
    next(err);
  }
}

/**
 * Handles removing a saved item by its SavedItem ID.
 *
 * @param {import('express').Request} req - Express request.
 * @param {import('express').Response} res - Express response.
 * @param {import('express').NextFunction} next - Express next middleware.
 * @returns {Promise<void>}
 */
export async function deleteSavedItemByIdHandler(req, res, next) {
  try {
    const result = await removeSavedItemById(req.user, req.params.id, getRequestContext(req));
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

/**
 * Handles removing a saved item by `(itemType, itemId)` query parameters.
 *
 * @param {import('express').Request} req - Express request.
 * @param {import('express').Response} res - Express response.
 * @param {import('express').NextFunction} next - Express next middleware.
 * @returns {Promise<void>}
 */
export async function deleteSavedItemByTargetHandler(req, res, next) {
  try {
    const result = await removeSavedItemByTarget(req.user, req.query, getRequestContext(req));
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

/**
 * @fileoverview Express route handlers for Phase 4.2 Freelance Project Posting & Discovery.
 */

import {
  closeClientProject,
  createClientProject,
  getClientProjectById,
  getOrInitClientProfile,
  getPublicProjectBySlug,
  listAdminProjects,
  listClientProjects,
  listPublicProjects,
  moderateFreelanceProject,
  softDeleteFreelanceProject,
  submitClientProject,
  updateClientProject,
  updateOwnClientProfile
} from './freelanceProject.service.js';

/**
 * @param {import('express').Response} res
 * @param {unknown} data
 * @param {number} [status=200]
 * @param {unknown} [meta]
 */
function sendSuccess(res, data, status = 200, meta = undefined) {
  return res.status(status).json({
    success: true,
    data,
    ...(meta !== undefined ? { meta } : {})
  });
}

/**
 * @param {import('express').Request} req
 */
function buildRequestContext(req) {
  return {
    ipAddress: req.ip || null,
    userAgent: req.get('user-agent') || null
  };
}

/**
 * GET /api/v1/freelance/projects
 * Public discovery listing for approved, open, non-expired projects.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function listPublicProjectsHandler(req, res, next) {
  try {
    const result = await listPublicProjects(req.query);
    return sendSuccess(res, { items: result.items }, 200, result.meta);
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/v1/freelance/projects/:slug
 * Public non-contact project detail (supports OD-26 closed/expired banner; returns 404 for hidden/deleted).
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function getPublicProjectDetailHandler(req, res, next) {
  try {
    const project = await getPublicProjectBySlug(req.params.slug);
    return sendSuccess(res, { project });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/v1/freelance/client/profile
 * Returns or auto-initializes authenticated CLIENT's lightweight ClientProfile (OD-24).
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function getOwnClientProfileHandler(req, res, next) {
  try {
    const profile = await getOrInitClientProfile(req.user);
    return sendSuccess(res, { profile });
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/v1/freelance/client/profile
 * Updates authenticated CLIENT's lightweight ClientProfile inline (OD-24).
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function updateOwnClientProfileHandler(req, res, next) {
  try {
    const profile = await updateOwnClientProfile(req.user, req.body, buildRequestContext(req));
    return sendSuccess(res, { profile });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/v1/freelance/client/projects
 * Lists projects owned by authenticated CLIENT.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function listClientProjectsHandler(req, res, next) {
  try {
    const result = await listClientProjects(req.user.id, req.query);
    return sendSuccess(res, { items: result.items }, 200, result.meta);
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/v1/freelance/client/projects/:id
 * Returns owned project detail including rejectionReason.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function getClientProjectDetailHandler(req, res, next) {
  try {
    const project = await getClientProjectById(req.params.id, req.user);
    return sendSuccess(res, { project });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/v1/freelance/client/projects
 * Creates a new project (DRAFT or immediate PENDING_REVIEW submit).
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function createClientProjectHandler(req, res, next) {
  try {
    const project = await createClientProject(req.user, req.body, buildRequestContext(req));
    return sendSuccess(res, { project }, 201);
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/v1/freelance/client/projects/:id
 * Updates an owned project (OCC protected; editing APPROVED returns it to PENDING_REVIEW).
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function updateClientProjectHandler(req, res, next) {
  try {
    const project = await updateClientProject(req.params.id, req.user, req.body, buildRequestContext(req));
    return sendSuccess(res, { project });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/v1/freelance/client/projects/:id/submit
 * Submits a DRAFT or REJECTED project for OD-15 pre-moderation.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function submitClientProjectHandler(req, res, next) {
  try {
    const project = await submitClientProject(req.params.id, req.user, req.body, buildRequestContext(req));
    return sendSuccess(res, { project });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/v1/freelance/client/projects/:id/close
 * Closes/withdraws an owned OPEN project (OD-26).
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function closeClientProjectHandler(req, res, next) {
  try {
    const project = await closeClientProject(req.params.id, req.user, req.body, buildRequestContext(req));
    return sendSuccess(res, { project });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/v1/freelance/admin/projects
 * Lists projects for Owner/Admin moderation queue.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function listAdminProjectsHandler(req, res, next) {
  try {
    const result = await listAdminProjects(req.query, req.user);
    return sendSuccess(res, { items: result.items }, 200, result.meta);
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/v1/freelance/admin/projects/:id/moderate
 * Approves, rejects (reason required), hides, or restores a project.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function moderateFreelanceProjectHandler(req, res, next) {
  try {
    const project = await moderateFreelanceProject(
      req.params.id,
      req.body,
      req.user,
      buildRequestContext(req)
    );
    return sendSuccess(res, { project });
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/v1/freelance/admin/projects/:id
 * Soft-deletes a project (`freelance:delete`).
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function deleteFreelanceProjectHandler(req, res, next) {
  try {
    const result = await softDeleteFreelanceProject(req.params.id, req.user, buildRequestContext(req));
    return sendSuccess(res, result);
  } catch (err) {
    return next(err);
  }
}

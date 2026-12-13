/**
 * @fileoverview Express route handlers for Phase 4.4 Active Project Workspace & Dispute Resolution.
 */

import {
  confirmProjectCancellation,
  confirmProjectCompletion,
  extendProjectDeadline,
  getClientDashboardOverview,
  getFreelancerDashboardOverview,
  getProjectWorkspace,
  openProjectDispute,
  postProjectProgress,
  rejectProjectCompletion,
  requestProjectCancellation,
  requestProjectCompletion,
  resolveProjectDispute
} from './freelanceWorkspace.service.js';

/**
 * @param {import('express').Request} req
 */
function buildContext(req) {
  return {
    ipAddress: req.ip || null,
    userAgent: req.get('user-agent') || null
  };
}

/**
 * GET /api/v1/freelance/workspace/:projectId
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function getProjectWorkspaceHandler(req, res, next) {
  try {
    const workspace = await getProjectWorkspace(req.params.projectId, req.user);
    return res.status(200).json({ success: true, data: { workspace } });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/v1/freelance/workspace/:projectId/progress
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function postProjectProgressHandler(req, res, next) {
  try {
    const workspace = await postProjectProgress(
      req.params.projectId,
      req.user,
      req.body,
      buildContext(req)
    );
    return res.status(200).json({ success: true, data: { workspace } });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/v1/freelance/workspace/:projectId/request-completion
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function requestProjectCompletionHandler(req, res, next) {
  try {
    const workspace = await requestProjectCompletion(
      req.params.projectId,
      req.user,
      req.body,
      buildContext(req)
    );
    return res.status(200).json({ success: true, data: { workspace } });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/v1/freelance/workspace/:projectId/confirm-completion
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function confirmProjectCompletionHandler(req, res, next) {
  try {
    const workspace = await confirmProjectCompletion(
      req.params.projectId,
      req.user,
      req.body,
      buildContext(req)
    );
    return res.status(200).json({ success: true, data: { workspace } });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/v1/freelance/workspace/:projectId/reject-completion
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function rejectProjectCompletionHandler(req, res, next) {
  try {
    const workspace = await rejectProjectCompletion(
      req.params.projectId,
      req.user,
      req.body,
      buildContext(req)
    );
    return res.status(200).json({ success: true, data: { workspace } });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/v1/freelance/workspace/:projectId/extend-deadline
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function extendProjectDeadlineHandler(req, res, next) {
  try {
    const workspace = await extendProjectDeadline(
      req.params.projectId,
      req.user,
      req.body,
      buildContext(req)
    );
    return res.status(200).json({ success: true, data: { workspace } });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/v1/freelance/workspace/:projectId/request-cancellation
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function requestProjectCancellationHandler(req, res, next) {
  try {
    const workspace = await requestProjectCancellation(
      req.params.projectId,
      req.user,
      req.body,
      buildContext(req)
    );
    return res.status(200).json({ success: true, data: { workspace } });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/v1/freelance/workspace/:projectId/confirm-cancellation
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function confirmProjectCancellationHandler(req, res, next) {
  try {
    const workspace = await confirmProjectCancellation(
      req.params.projectId,
      req.user,
      req.body,
      buildContext(req)
    );
    return res.status(200).json({ success: true, data: { workspace } });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/v1/freelance/workspace/:projectId/dispute
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function openProjectDisputeHandler(req, res, next) {
  try {
    const workspace = await openProjectDispute(
      req.params.projectId,
      req.user,
      req.body,
      buildContext(req)
    );
    return res.status(200).json({ success: true, data: { workspace } });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/v1/freelance/admin/projects/:projectId/resolve-dispute
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function resolveProjectDisputeHandler(req, res, next) {
  try {
    const project = await resolveProjectDispute(
      req.params.projectId,
      req.user,
      req.body,
      buildContext(req)
    );
    return res.status(200).json({ success: true, data: { project } });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/v1/freelance/freelancer/overview
 */
export async function getFreelancerOverviewHandler(req, res, next) {
  try {
    const data = await getFreelancerDashboardOverview(req.user);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/v1/freelance/client/overview
 */
export async function getClientOverviewHandler(req, res, next) {
  try {
    const data = await getClientDashboardOverview(req.user);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

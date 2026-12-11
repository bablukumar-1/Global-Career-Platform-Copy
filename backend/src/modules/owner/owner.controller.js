import { queryAuditLogs } from '../audit/audit.service.js';
import {
  createOrPromoteAdmin,
  getAdminPermissionsDetail,
  grantAdminPermissions,
  listAdmins,
  removeAdminPermission,
  revokeUserSessions,
  updateAdminPermissions
} from './owner.service.js';

/**
 * @param {import('express').Request} req
 * @returns {{ ipAddress: string | null, userAgent: string | null }}
 */
function getRequestContext(req) {
  return {
    ipAddress: req.ip || req.socket?.remoteAddress || null,
    userAgent: req.get('user-agent') || null
  };
}

/**
 * GET /api/v1/owner/admins
 */
export async function listAdminsHandler(_req, res, next) {
  try {
    const admins = await listAdmins();
    res.status(200).json({
      success: true,
      data: { admins }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/v1/owner/admins
 */
export async function createAdminHandler(req, res, next) {
  try {
    const admin = await createOrPromoteAdmin(req.body, req.user, getRequestContext(req));
    res.status(201).json({
      success: true,
      data: { admin }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/v1/owner/admins/:id/permissions
 */
export async function getAdminPermissionsDetailHandler(req, res, next) {
  try {
    const detail = await getAdminPermissionsDetail(req.params.id);
    res.status(200).json({
      success: true,
      data: detail
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/v1/owner/admins/:id/permissions/grant
 */
export async function grantAdminPermissionsHandler(req, res, next) {
  try {
    const admin = await grantAdminPermissions(
      req.params.id,
      req.body,
      req.user,
      getRequestContext(req)
    );
    res.status(200).json({
      success: true,
      data: { admin }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * DELETE /api/v1/owner/admins/:id/permissions/:permission
 */
export async function removeAdminPermissionHandler(req, res, next) {
  try {
    const admin = await removeAdminPermission(
      req.params.id,
      req.params.permission,
      req.body,
      req.user,
      getRequestContext(req)
    );
    res.status(200).json({
      success: true,
      data: { admin }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/v1/owner/admins/:id/permissions
 */
export async function updateAdminPermissionsHandler(req, res, next) {
  try {
    const admin = await updateAdminPermissions(
      req.params.id,
      req.body,
      req.user,
      getRequestContext(req)
    );
    res.status(200).json({
      success: true,
      data: { admin }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/v1/owner/users/:id/revoke-sessions
 */
export async function revokeUserSessionsHandler(req, res, next) {
  try {
    const result = await revokeUserSessions(req.params.id, req.user, getRequestContext(req));
    res.status(200).json({
      success: true,
      data: result
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/v1/owner/audit-logs
 */
export async function listAuditLogsHandler(req, res, next) {
  try {
    const result = await queryAuditLogs(req.query);
    res.status(200).json({
      success: true,
      data: { items: result.items },
      meta: result.meta
    });
  } catch (err) {
    next(err);
  }
}

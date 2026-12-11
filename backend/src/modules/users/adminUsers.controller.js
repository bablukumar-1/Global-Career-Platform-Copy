import {
  getManagedUserDetail,
  listManagedUsers,
  updateManagedUserStatus
} from './adminUsers.service.js';

function getRequestContext(req) {
  return {
    ipAddress: req.ip || req.socket?.remoteAddress || null,
    userAgent: req.get('user-agent') || null
  };
}

/**
 * Lists managed users for Owner or delegated Admin (`users:read`).
 */
export async function listManagedUsersHandler(req, res, next) {
  try {
    const result = await listManagedUsers(req.query, req.user);
    res.status(200).json({
      success: true,
      data: { items: result.items },
      meta: result.meta
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Returns safe user details and audit history (`users:read`).
 */
export async function getManagedUserDetailHandler(req, res, next) {
  try {
    const detail = await getManagedUserDetail(req.params.id, req.user);
    res.status(200).json({ success: true, data: detail });
  } catch (err) {
    next(err);
  }
}

/**
 * Suspends or reactivates a user account (`users:suspend`).
 */
export async function updateManagedUserStatusHandler(req, res, next) {
  try {
    const result = await updateManagedUserStatus(
      req.params.id,
      req.body,
      req.user,
      getRequestContext(req)
    );
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

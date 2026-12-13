import { unsubscribeDigestByToken } from './alertDigest.service.js';
import {
  createAdminAlert,
  getAdminAlertDetail,
  getAlertsHub,
  getTickerAlerts,
  getUserAlertPreferences,
  listAdminAlerts,
  lookupAlertTargets,
  pinAdminAlert,
  toggleAdminAlertStatus,
  toggleUserAlertStatus,
  updateAdminAlert,
  upsertUserAlertPreferences
} from './alerts.service.js';

/**
 * Extracts client IP and user-agent metadata for audit logging.
 *
 * @param {import('express').Request} req
 * @returns {{ ipAddress: string | null, userAgent: string | null }}
 */
function getRequestContext(req) {
  return {
    ipAddress: req.ip || null,
    userAgent: req.get('user-agent') || null
  };
}

/**
 * GET /api/v1/alerts/ticker
 */
export async function getTickerAlertsHandler(req, res, next) {
  try {
    const items = await getTickerAlerts(req.query);
    res.status(200).json({
      success: true,
      data: { items }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/v1/alerts/hub
 */
export async function getAlertsHubHandler(req, res, next) {
  try {
    const result = await getAlertsHub(req.query, req.user?.id ?? null);
    res.status(200).json({
      success: true,
      data: {
        items: result.items,
        disabledPortals: result.disabledPortals,
        preferencesApplied: result.preferencesApplied
      },
      meta: result.meta
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/v1/alerts/preferences
 */
export async function getAlertPreferencesHandler(req, res, next) {
  try {
    const preferences = await getUserAlertPreferences(req.user.id);
    res.status(200).json({
      success: true,
      data: { preferences }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET / POST /api/v1/alerts/digest/unsubscribe
 */
export async function unsubscribeAlertDigestHandler(req, res, next) {
  try {
    const token = req.query?.token || req.body?.token;
    const result = await unsubscribeDigestByToken(token);
    res.status(200).json({
      success: true,
      data: result
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PUT /api/v1/alerts/preferences
 */
export async function upsertAlertPreferencesHandler(req, res, next) {
  try {
    const preferences = await upsertUserAlertPreferences(req.user.id, req.body);
    res.status(200).json({
      success: true,
      data: { preferences }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/v1/alerts/preferences/status
 */
export async function toggleAlertStatusHandler(req, res, next) {
  try {
    const preferences = await toggleUserAlertStatus(req.user.id, req.body.isActive);
    res.status(200).json({
      success: true,
      data: { preferences }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/v1/alerts/admin
 */
export async function listAdminAlertsHandler(req, res, next) {
  try {
    const result = await listAdminAlerts(req.user, req.query);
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
 * GET /api/v1/alerts/admin/lookup-targets
 */
export async function lookupAlertTargetsHandler(req, res, next) {
  try {
    const items = await lookupAlertTargets(req.user, req.query);
    res.status(200).json({ success: true, data: { items } });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/v1/alerts/admin/:id
 */
export async function getAdminAlertDetailHandler(req, res, next) {
  try {
    const alert = await getAdminAlertDetail(req.user, req.params.id);
    res.status(200).json({ success: true, data: { alert } });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/v1/alerts/admin
 */
export async function createAdminAlertHandler(req, res, next) {
  try {
    const alert = await createAdminAlert(req.user, req.body, getRequestContext(req));
    res.status(201).json({ success: true, data: { alert } });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/v1/alerts/admin/:id
 */
export async function updateAdminAlertHandler(req, res, next) {
  try {
    const alert = await updateAdminAlert(req.user, req.params.id, req.body, getRequestContext(req));
    res.status(200).json({ success: true, data: { alert } });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/v1/alerts/admin/:id/status
 */
export async function toggleAdminAlertStatusHandler(req, res, next) {
  try {
    const alert = await toggleAdminAlertStatus(
      req.user,
      req.params.id,
      req.body,
      getRequestContext(req)
    );
    res.status(200).json({ success: true, data: { alert } });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/v1/alerts/admin/:id/pin
 */
export async function pinAdminAlertHandler(req, res, next) {
  try {
    const alert = await pinAdminAlert(req.user, req.params.id, req.body, getRequestContext(req));
    res.status(200).json({ success: true, data: { alert } });
  } catch (err) {
    next(err);
  }
}

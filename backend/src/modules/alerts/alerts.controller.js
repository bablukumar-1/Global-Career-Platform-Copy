import {
  getTickerAlerts,
  getUserAlertPreferences,
  toggleUserAlertStatus,
  upsertUserAlertPreferences
} from './alerts.service.js';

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

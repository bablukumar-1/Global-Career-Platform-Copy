import { listSettings, upsertSetting } from './settings.service.js';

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
 * GET /api/v1/owner/settings
 */
export async function listSettingsHandler(_req, res, next) {
  try {
    const settings = await listSettings();
    res.status(200).json({
      success: true,
      data: { settings }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/v1/owner/settings/:key
 */
export async function updateSettingHandler(req, res, next) {
  try {
    const setting = await upsertSetting(req.params.key, req.body, req.user, getRequestContext(req));
    res.status(200).json({
      success: true,
      data: { setting }
    });
  } catch (err) {
    next(err);
  }
}

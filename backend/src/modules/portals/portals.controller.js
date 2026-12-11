import {
  getAllPortalConfigs,
  getPortalConfigDetail,
  updatePortalStatus
} from './portals.service.js';

function getRequestContext(req) {
  return {
    ipAddress: req.ip || req.socket?.remoteAddress || null,
    userAgent: req.get('user-agent') || null
  };
}

/**
 * Public endpoint: returns portal availability statuses without private admin details.
 */
export async function getPublicPortalStatusesHandler(_req, res, next) {
  try {
    const { portals, items } = await getAllPortalConfigs();
    const publicPortals = Object.fromEntries(
      Object.entries(portals).map(([code, p]) => [
        code,
        {
          code: p.code,
          name: p.name,
          description: p.description,
          enabled: p.enabled,
          maintenanceMessage: p.maintenanceMessage
        }
      ])
    );
    res.status(200).json({
      success: true,
      data: {
        portals: publicPortals,
        items: items.map((p) => publicPortals[p.code])
      }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Owner-only: returns all portal configurations and OCC version.
 */
export async function listOwnerPortalsHandler(_req, res, next) {
  try {
    const result = await getAllPortalConfigs();
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

/**
 * Owner-only: returns single portal configuration and recent audit logs.
 */
export async function getOwnerPortalDetailHandler(req, res, next) {
  try {
    const detail = await getPortalConfigDetail(req.params.code);
    res.status(200).json({ success: true, data: detail });
  } catch (err) {
    next(err);
  }
}

/**
 * Owner-only: enables or disables a portal.
 */
export async function updateOwnerPortalStatusHandler(req, res, next) {
  try {
    const result = await updatePortalStatus(
      req.params.code,
      req.body,
      req.user,
      getRequestContext(req)
    );
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

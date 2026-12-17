import { getDatabaseHealth } from '../../config/db.js';
import { env } from '../../config/env.js';
import { getOwnerPlatformOverview } from './ownerOverview.service.js';

/**
 * GET /api/v1/owner/overview
 * Returns real-time platform overview aggregations for the Owner.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 * @returns {Promise<void>}
 */
export async function getOwnerOverviewHandler(req, res, next) {
  try {
    const overview = await getOwnerPlatformOverview(req.query);
    res.status(200).json({
      success: true,
      data: overview
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/v1/owner/system-status
 * Returns live API, uptime, environment, and MongoDB connectivity status for the Owner only.
 *
 * @param {import('express').Request} _req
 * @param {import('express').Response} res
 * @returns {void}
 */
export function getOwnerSystemStatusHandler(_req, res) {
  const dbHealth = getDatabaseHealth();
  const isHealthy = dbHealth.connected;

  res.status(200).json({
    success: isHealthy,
    data: {
      service: 'gljobfinder-api',
      status: isHealthy ? 'ok' : 'degraded',
      environment: env.nodeEnv,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      database: dbHealth
    }
  });
}

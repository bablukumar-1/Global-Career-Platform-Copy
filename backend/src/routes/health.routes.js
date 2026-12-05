import { Router } from 'express';
import { getDatabaseHealth } from '../config/db.js';
import { env } from '../config/env.js';

const router = Router();

/**
 * GET /api/v1/health
 * Reports application status, uptime, environment mode, and accurate MongoDB connectivity.
 * Returns HTTP 200 when healthy (DB connected) and HTTP 503 when degraded (DB disconnected).
 *
 * @param {import('express').Request} _req - Incoming HTTP request.
 * @param {import('express').Response} res - Outgoing HTTP response.
 * @returns {void}
 */
router.get('/health', (_req, res) => {
  const dbHealth = getDatabaseHealth();
  const isHealthy = dbHealth.connected;

  res.status(isHealthy ? 200 : 503).json({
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
});

export default router;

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

router.get('/health/live', (_req, res) => {
  res.status(200).json({
    success: true,
    data: {
      service: 'gljobfinder-api',
      status: 'live',
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString()
    }
  });
});

router.get('/health/ready', (_req, res) => {
  const dbHealth = getDatabaseHealth();
  const isReady = dbHealth.connected;

  res.status(isReady ? 200 : 503).json({
    success: isReady,
    data: {
      service: 'gljobfinder-api',
      status: isReady ? 'ready' : 'not_ready',
      database: dbHealth,
      timestamp: new Date().toISOString()
    }
  });
});

export default router;

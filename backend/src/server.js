import http from 'node:http';
import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { env } from './config/env.js';
import { startAlertDigestScheduler } from './modules/alerts/alertDigest.service.js';
import { startAnalyticsRollupScheduler } from './modules/analytics/analyticsRollup.service.js';

/** @type {http.Server | null} */
let server = null;

/** @type {boolean} */
let isShuttingDown = false;

/**
 * Gracefully shuts down the HTTP server and closes the MongoDB connection.
 *
 * @param {string} signal - OS termination signal or fatal event name.
 * @param {number} exitCode - Process exit code.
 * @returns {Promise<void>}
 */
async function shutdown(signal, exitCode = 0) {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;
  console.info(`[SERVER] Received ${signal}. Starting graceful shutdown...`);

  const forceExitTimer = setTimeout(() => {
    console.error('[SERVER] Graceful shutdown timed out. Forcing exit.');
    process.exit(1);
  }, 10000);
  forceExitTimer.unref();

  try {
    if (server) {
      await new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
      console.info('[SERVER] HTTP server closed');
    }
    await disconnectDatabase();
    process.exit(exitCode);
  } catch (err) {
    console.error(`[SERVER] Error during shutdown: ${err.message}`);
    process.exit(1);
  }
}

/**
 * Application bootstrap: connects to MongoDB and starts the Express HTTP server.
 *
 * @returns {Promise<void>}
 */
async function bootstrap() {
  try {
    await connectDatabase();

    const app = createApp();
    server = http.createServer(app);

    server.listen(env.port, () => {
      console.info(
        `[SERVER] Global Career Platform API listening on http://localhost:${env.port}/api/v1 (${env.nodeEnv})`
      );
      if (env.nodeEnv !== 'test') {
        startAnalyticsRollupScheduler();
        startAlertDigestScheduler();
      }
    });
  } catch (err) {
    console.error(`[SERVER] Failed to start: ${err.message}`);
    await disconnectDatabase().catch(() => {});
    process.exit(1);
  }
}

process.on('SIGINT', () => void shutdown('SIGINT', 0));
process.on('SIGTERM', () => void shutdown('SIGTERM', 0));
process.on('unhandledRejection', (reason) => {
  const message = reason instanceof Error ? reason.message : String(reason);
  console.error(`[SERVER] Unhandled Rejection: ${message}`);
  void shutdown('unhandledRejection', 1);
});
process.on('uncaughtException', (err) => {
  console.error(`[SERVER] Uncaught Exception: ${err.message}`);
  void shutdown('uncaughtException', 1);
});

void bootstrap();

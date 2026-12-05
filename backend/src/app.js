import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import { errorHandler } from './middlewares/errorHandler.js';
import { notFoundHandler } from './middlewares/notFoundHandler.js';
import apiV1Router from './routes/index.js';

/**
 * Configures and returns the Express application instance.
 * Includes security headers, CORS allowlist, request size limits,
 * HTTP request logging, `/api/v1` routing, and centralized error handling.
 *
 * @returns {import('express').Express}
 */
export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || env.corsOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        const corsError = new Error('CORS origin not allowed');
        corsError.statusCode = 403;
        corsError.code = 'CORS_FORBIDDEN';
        callback(corsError);
      },
      credentials: true
    })
  );

  app.use(express.json({ limit: env.requestBodyLimit }));
  app.use(express.urlencoded({ extended: false, limit: env.requestBodyLimit }));

  if (env.nodeEnv !== 'test') {
    app.use(morgan(env.nodeEnv === 'development' ? 'dev' : 'combined'));
  }

  app.use('/api/v1', apiV1Router);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

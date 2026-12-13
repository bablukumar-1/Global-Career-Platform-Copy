import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import { errorHandler } from './middlewares/errorHandler.js';
import { notFoundHandler } from './middlewares/notFoundHandler.js';
import { sanitizeRequest } from './middlewares/sanitize.middleware.js';
import seoRoutes from './modules/seo/seo.routes.js';
import { createApiV1Router } from './routes/index.js';

/**
 * Configures and returns the Express application instance.
 * Includes security headers, CORS allowlist, cookie parsing, request size limits,
 * NoSQL operator sanitization, HTTP request logging, `/api/v1` routing, and centralized error handling.
 *
 * @param {{ rateLimitConfig?: { loginMax?: number, authMax?: number } }} [options]
 * @returns {import('express').Express}
 */
export function createApp(options = {}) {
  const app = express();

  app.set('trust proxy', env.trustProxy);
  app.disable('x-powered-by');
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'https:'],
          connectSrc: ["'self'"],
          fontSrc: ["'self'", 'data:'],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"]
        }
      }
    })
  );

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

  app.use(cookieParser());
  app.use(express.json({ limit: env.requestBodyLimit }));
  app.use(express.urlencoded({ extended: false, limit: env.requestBodyLimit }));
  app.use(sanitizeRequest);

  if (env.nodeEnv !== 'test') {
    app.use(morgan(env.nodeEnv === 'development' ? 'dev' : 'combined'));
  }

  app.use('/', seoRoutes);
  app.use('/api/v1', createApiV1Router(options));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

import { ZodError } from 'zod';
import { env } from '../config/env.js';

/**
 * Centralized Express error-handling middleware.
 * Formats Zod validation errors, malformed JSON syntax errors, and unexpected errors
 * without exposing stack traces, secrets, or database credentials in responses.
 *
 * @param {Error & { statusCode?: number, code?: string, type?: string }} err - Thrown error.
 * @param {import('express').Request} req - Incoming HTTP request.
 * @param {import('express').Response} res - Outgoing HTTP response.
 * @param {import('express').NextFunction} _next - Express next callback.
 * @returns {void}
 */
export function errorHandler(err, req, res, _next) {
  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request payload',
        details: err.issues.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message
        }))
      }
    });
    return;
  }

  if (err?.type === 'entity.parse.failed') {
    res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body'
      }
    });
    return;
  }

  const statusCode =
    typeof err?.statusCode === 'number' && err.statusCode >= 400 && err.statusCode < 600
      ? err.statusCode
      : 500;

  if (env.nodeEnv !== 'test') {
    console.error(`[ERROR] ${req.method} ${req.originalUrl} -> ${err.message}`);
  }

  res.status(statusCode).json({
    success: false,
    error: {
      code: err?.code || (statusCode === 500 ? 'INTERNAL_SERVER_ERROR' : 'REQUEST_ERROR'),
      message: statusCode === 500 ? 'An unexpected internal error occurred' : err.message
    }
  });
}

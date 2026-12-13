/**
 * @fileoverview Express controller handlers for Phase 6 Analytics ingestion, reporting, and export.
 */

import { exportAnalyticsReport } from './analyticsExport.service.js';
import { ingestAnalyticsEvents } from './analyticsIngestion.service.js';
import {
  getAnalyticsSummary,
  getAnalyticsTrends,
  getCountryAnalytics,
  getFreelancePortalAnalytics,
  getGovPortalAnalytics,
  getPrivateJobsAnalytics,
  getSearchAnalytics,
  getToolsAndBlogAnalytics
} from './analyticsReporting.service.js';

/**
 * Handles `POST /api/v1/analytics/events`.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 * @returns {Promise<void>}
 */
export async function ingestAnalyticsEventsHandler(req, res, next) {
  try {
    const result = await ingestAnalyticsEvents({
      req,
      payload: req.body,
      isAuthenticated: Boolean(req.user?.id)
    });

    res.status(202).json({
      success: true,
      data: result
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Handles `GET /api/v1/analytics/summary`.
 */
export async function getAnalyticsSummaryHandler(req, res, next) {
  try {
    const data = await getAnalyticsSummary(req.user, req.validated?.query ?? req.query);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

/**
 * Handles `GET /api/v1/analytics/trends`.
 */
export async function getAnalyticsTrendsHandler(req, res, next) {
  try {
    const data = await getAnalyticsTrends(req.user, req.validated?.query ?? req.query);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

/**
 * Handles `GET /api/v1/analytics/portals/gov`.
 */
export async function getGovPortalAnalyticsHandler(req, res, next) {
  try {
    const data = await getGovPortalAnalytics(req.user, req.validated?.query ?? req.query);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

/**
 * Handles `GET /api/v1/analytics/portals/private-jobs`.
 */
export async function getPrivateJobsAnalyticsHandler(req, res, next) {
  try {
    const data = await getPrivateJobsAnalytics(req.user, req.validated?.query ?? req.query);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

/**
 * Handles `GET /api/v1/analytics/portals/freelance`.
 */
export async function getFreelancePortalAnalyticsHandler(req, res, next) {
  try {
    const data = await getFreelancePortalAnalytics(req.user, req.validated?.query ?? req.query);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

/**
 * Handles `GET /api/v1/analytics/portals/tools-blog`.
 */
export async function getToolsAndBlogAnalyticsHandler(req, res, next) {
  try {
    const data = await getToolsAndBlogAnalytics(req.user, req.validated?.query ?? req.query);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

/**
 * Handles `GET /api/v1/analytics/countries`.
 */
export async function getCountryAnalyticsHandler(req, res, next) {
  try {
    const data = await getCountryAnalytics(req.user, req.validated?.query ?? req.query);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

/**
 * Handles `GET /api/v1/analytics/searches`.
 */
export async function getSearchAnalyticsHandler(req, res, next) {
  try {
    const data = await getSearchAnalytics(req.user, req.validated?.query ?? req.query);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

/**
 * Handles `GET /api/v1/analytics/export` (`OWNER`-only per OD-49).
 */
export async function exportAnalyticsReportHandler(req, res, next) {
  try {
    const report = await exportAnalyticsReport(req.user, req.validated?.query ?? req.query, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent')
    });
    res.setHeader('Content-Type', report.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${report.filename}"`);
    res.send(report.body);
  } catch (err) {
    next(err);
  }
}

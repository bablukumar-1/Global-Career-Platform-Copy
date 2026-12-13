/**
 * @fileoverview OWNER-only analytics CSV/JSON export service with formula-injection protection
 * and mandatory AuditLog recording (OD-49).
 */

import { createAuditLog } from '../audit/audit.service.js';
import {
  getAnalyticsSummary,
  getAnalyticsTrends,
  getCountryAnalytics
} from './analyticsReporting.service.js';

const FORMULA_PREFIX_REGEX = /^[=+\-@\t\r]/;

/**
 * Escapes a value for RFC-4180 CSV and neutralizes spreadsheet formula injection.
 *
 * @param {unknown} value
 * @returns {string}
 */
export function escapeCsvCell(value) {
  if (value === null || value === undefined) {
    return '';
  }
  let str = String(value);
  if (FORMULA_PREFIX_REGEX.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Generates an aggregated analytics report (`csv` or `json`) for `OWNER` only
 * and records an immutable `ANALYTICS_EXPORTED` audit log entry.
 *
 * @param {Record<string, any>} user
 * @param {Record<string, any>} query
 * @param {{ ipAddress?: string, userAgent?: string }} [context]
 * @returns {Promise<{ contentType: string, filename: string, body: string }>}
 */
export async function exportAnalyticsReport(user, query, context = {}) {
  const format = query.format === 'json' ? 'json' : 'csv';

  const [summary, trends, countries] = await Promise.all([
    getAnalyticsSummary(user, query),
    getAnalyticsTrends(user, query),
    getCountryAnalytics(user, query)
  ]);

  await createAuditLog({
    actorId: user.id,
    actorRole: user.roleCode,
    action: 'ANALYTICS_EXPORTED',
    resourceType: 'ANALYTICS_REPORT',
    status: 'SUCCESS',
    metadata: {
      format,
      preset: summary.window.preset,
      fromKey: summary.window.fromKey,
      toKey: summary.window.toKey,
      portalCode: query.portalCode || 'ALL',
      countryCode: query.countryCode || 'ALL'
    },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent
  });

  const filenameBase = `gcp-analytics-${summary.window.fromKey}-to-${summary.window.toKey}`;

  if (format === 'json') {
    return {
      contentType: 'application/json; charset=utf-8',
      filename: `${filenameBase}.json`,
      body: JSON.stringify({ summary, trends, countries }, null, 2)
    };
  }

  const lines = [
    ['Section', 'DateOrKey', 'PageViews', 'UniqueVisitors', 'Sessions', 'ApplyClicks', 'Searches', 'NewRegistrations'].map(
      escapeCsvCell
    ).join(',')
  ];

  for (const row of trends.series) {
    lines.push(
      [
        'DAILY_TREND',
        row.dateKey,
        row.pageViews,
        row.uniqueVisitorsCount,
        row.sessionsCount,
        row.applyClicksCount,
        row.searchCount,
        row.newRegistrations
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  for (const row of countries.visitorCountries) {
    lines.push(
      [
        'VISITOR_COUNTRY',
        row.countryCode,
        row.pageViews,
        row.uniqueVisitorsCount,
        row.sessionsCount,
        row.applyClicksCount,
        0,
        0
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  for (const row of countries.registeredUserCountries) {
    lines.push(
      [
        'REGISTERED_USER_COUNTRY',
        row.countryCode,
        0,
        0,
        0,
        0,
        row.totalUsers,
        row.newRegistrations
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  return {
    contentType: 'text/csv; charset=utf-8',
    filename: `${filenameBase}.csv`,
    body: lines.join('\r\n')
  };
}

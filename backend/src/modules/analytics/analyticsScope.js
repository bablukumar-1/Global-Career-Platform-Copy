/**
 * @fileoverview RBAC scope enforcement and UTC date-window helpers for Phase 6 analytics (OD-48).
 */

import { ANALYTICS_PORTAL_CODES } from '../../models/analyticsEvent.model.js';
import { AppError } from '../../utils/appError.js';
import { ROLES } from '../rbac/rbac.constants.js';
import { toUtcDateKey } from './analyticsPrivacy.js';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Resolves effective portal and country filters for `OWNER` vs scoped `ADMIN` (`analytics:read`).
 * `ADMIN` is strictly restricted server-side to `delegatedScope.portals` and `delegatedScope.countries`.
 *
 * @param {Record<string, any>} user
 * @param {{ portalCode?: string, countryCode?: string }} requested
 * @returns {{
 *   isOwner: boolean,
 *   allowedPortals: string[] | null,
 *   allowedCountries: string[] | null,
 *   portalMatch: string | { $in: string[] } | undefined,
 *   countryMatch: string | { $in: string[] } | undefined
 * }}
 */
export function resolveAnalyticsScope(user, requested = {}) {
  const isOwner = user?.roleCode === ROLES.OWNER;
  const reqPortal = requested.portalCode ? String(requested.portalCode).toUpperCase() : undefined;
  const reqCountry = requested.countryCode ? String(requested.countryCode).toUpperCase() : undefined;

  if (isOwner) {
    return {
      isOwner: true,
      allowedPortals: null,
      allowedCountries: null,
      portalMatch: reqPortal,
      countryMatch: reqCountry
    };
  }

  const scopedPortals = Array.isArray(user?.delegatedScope?.portals)
    ? user.delegatedScope.portals.map((p) => String(p).toUpperCase())
    : [];
  const scopedCountries = Array.isArray(user?.delegatedScope?.countries)
    ? user.delegatedScope.countries.map((c) => String(c).toUpperCase())
    : [];

  if (scopedPortals.length === 0 || scopedCountries.length === 0) {
    throw new AppError(
      'Delegated analytics scope requires at least one allowed portal and country',
      403,
      'FORBIDDEN'
    );
  }

  if (reqPortal && !scopedPortals.includes(reqPortal)) {
    throw new AppError('Requested portal is outside your delegated analytics scope', 403, 'FORBIDDEN');
  }
  if (reqCountry && !scopedCountries.includes(reqCountry)) {
    throw new AppError('Requested country is outside your delegated analytics scope', 403, 'FORBIDDEN');
  }

  return {
    isOwner: false,
    allowedPortals: scopedPortals,
    allowedCountries: scopedCountries,
    portalMatch: reqPortal ?? { $in: scopedPortals },
    countryMatch: reqCountry ?? { $in: scopedCountries }
  };
}

/**
 * Checks whether the user is allowed to view deep-dive analytics for a specific portal.
 *
 * @param {Record<string, any>} user
 * @param {'GOV' | 'PRIVATE' | 'FREELANCE' | 'TOOLS' | 'BLOG'} portalCode
 * @returns {boolean}
 */
export function isPortalInAnalyticsScope(user, portalCode) {
  if (user?.roleCode === ROLES.OWNER) {
    return true;
  }
  const scopedPortals = Array.isArray(user?.delegatedScope?.portals)
    ? user.delegatedScope.portals.map((p) => String(p).toUpperCase())
    : [];
  return scopedPortals.includes(portalCode);
}

/**
 * Computes UTC date keys and prior-period comparison boundaries for a filter preset.
 *
 * @param {{ preset?: 'today' | '7d' | '30d' | '90d' | 'custom', from?: string, to?: string }} params
 * @returns {{
 *   preset: string,
 *   fromKey: string,
 *   toKey: string,
 *   fromDate: Date,
 *   toDateExclusive: Date,
 *   prevFromKey: string,
 *   prevToKey: string,
 *   prevFromDate: Date,
 *   prevToDateExclusive: Date,
 *   todayKey: string,
 *   includesToday: boolean,
 *   days: number
 * }}
 */
export function resolveAnalyticsDateWindow(params = {}) {
  const preset = params.preset || '30d';
  const now = new Date();
  const todayKey = toUtcDateKey(now);
  const todayUtc = new Date(`${todayKey}T00:00:00.000Z`);

  let fromDate;
  let toDateInclusive;

  if (preset === 'custom') {
    fromDate = new Date(`${params.from}T00:00:00.000Z`);
    toDateInclusive = new Date(`${params.to}T00:00:00.000Z`);
    if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDateInclusive.getTime())) {
      throw new AppError('Invalid custom date range', 400, 'VALIDATION_ERROR');
    }
    if (fromDate > toDateInclusive) {
      throw new AppError('Start date must be on or before end date', 400, 'VALIDATION_ERROR');
    }
  } else {
    const daysMap = { today: 1, '7d': 7, '30d': 30, '90d': 90 };
    const span = daysMap[preset] ?? 30;
    toDateInclusive = todayUtc;
    fromDate = new Date(todayUtc.getTime() - (span - 1) * MS_PER_DAY);
  }

  const days = Math.round((toDateInclusive.getTime() - fromDate.getTime()) / MS_PER_DAY) + 1;
  if (days > 365) {
    throw new AppError('Date range cannot exceed 365 days', 400, 'VALIDATION_ERROR');
  }

  const toDateExclusive = new Date(toDateInclusive.getTime() + MS_PER_DAY);
  const prevToInclusive = new Date(fromDate.getTime() - MS_PER_DAY);
  const prevFromDate = new Date(prevToInclusive.getTime() - (days - 1) * MS_PER_DAY);
  const prevToDateExclusive = fromDate;

  const fromKey = toUtcDateKey(fromDate);
  const toKey = toUtcDateKey(toDateInclusive);

  return {
    preset,
    fromKey,
    toKey,
    fromDate,
    toDateExclusive,
    prevFromKey: toUtcDateKey(prevFromDate),
    prevToKey: toUtcDateKey(prevToInclusive),
    prevFromDate,
    prevToDateExclusive,
    todayKey,
    includesToday: toKey >= todayKey && fromKey <= todayKey,
    days
  };
}

/**
 * Generates an ordered list of UTC `YYYY-MM-DD` keys from `fromDate` to `days` count.
 *
 * @param {Date} fromDate
 * @param {number} days
 * @returns {string[]}
 */
export function buildDateKeySeries(fromDate, days) {
  const keys = [];
  for (let i = 0; i < days; i += 1) {
    keys.push(toUtcDateKey(new Date(fromDate.getTime() + i * MS_PER_DAY)));
  }
  return keys;
}

export { ANALYTICS_PORTAL_CODES };

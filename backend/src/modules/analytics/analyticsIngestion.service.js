/**
 * @fileoverview Service for privacy-conscious Phase 6 analytics event ingestion.
 * Enforces DNT: 1 opt-out, bot filtering, OD-13 portal gating, and OD-21 trusted-proxy country resolution.
 */

import { AnalyticsEvent } from '../../models/analyticsEvent.model.js';
import { getAllPortalConfigs } from '../portals/portals.service.js';
import {
  classifyTrafficSource,
  extractReferrerDomain,
  isBotUserAgent,
  isDoNotTrackEnabled,
  resolveVisitorCountryCode,
  sanitizeRoutePath,
  scrubSearchKeyword,
  toUtcDateKey
} from './analyticsPrivacy.js';

const PORTAL_SCOPED_CODES = new Set(['GOV', 'PRIVATE', 'FREELANCE', 'TOOLS', 'BLOG']);

/**
 * Ingests 1 to 10 analytics events after applying DNT, bot, portal-status, and PII checks.
 *
 * @param {{
 *   req: import('express').Request,
 *   payload: Record<string, any>,
 *   isAuthenticated: boolean
 * }} params
 * @returns {Promise<{ accepted: number, dropped: number, reason?: string }>}
 */
export async function ingestAnalyticsEvents({ req, payload, isAuthenticated }) {
  if (isDoNotTrackEnabled(req)) {
    return { accepted: 0, dropped: 1, reason: 'DNT_ENABLED' };
  }

  const userAgent = req.headers?.['user-agent'];
  if (isBotUserAgent(userAgent)) {
    return { accepted: 0, dropped: 1, reason: 'BOT_FILTERED' };
  }

  const rawEvents = Array.isArray(payload?.events) ? payload.events : [payload];
  if (rawEvents.length === 0) {
    return { accepted: 0, dropped: 0 };
  }

  const { items: portalStatuses } = await getAllPortalConfigs();
  const enabledPortals = new Set(
    (portalStatuses || []).filter((p) => p.enabled).map((p) => p.code)
  );

  const now = new Date();
  const dateKey = toUtcDateKey(now);
  const expiresAt = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);
  const appHost = typeof req.headers?.host === 'string' ? req.headers.host.split(':')[0] : undefined;

  const docs = [];
  let dropped = 0;

  for (const item of rawEvents) {
    if (PORTAL_SCOPED_CODES.has(item.portalCode) && !enabledPortals.has(item.portalCode)) {
      dropped += 1;
      continue;
    }

    const referrerDomain = extractReferrerDomain(item.referrer);
    const trafficSource = classifyTrafficSource(referrerDomain, item.utmSource, appHost);
    const countryCode = resolveVisitorCountryCode(req, item.activeSiteCountry);

    docs.push({
      eventType: item.eventType,
      portalCode: item.portalCode || 'GLOBAL',
      countryCode,
      visitorId: item.visitorId,
      sessionId: item.sessionId,
      isNewVisitor: Boolean(item.isNewVisitor),
      isAuthenticated: Boolean(isAuthenticated),
      routePath: sanitizeRoutePath(item.routePath),
      targetType: item.targetType ?? null,
      targetId: item.targetId ?? null,
      searchKeyword:
        item.eventType === 'SEARCH' ? scrubSearchKeyword(item.searchKeyword) : null,
      searchResultsCount:
        item.eventType === 'SEARCH' && typeof item.searchResultsCount === 'number'
          ? item.searchResultsCount
          : null,
      toolSlug: item.toolSlug ?? null,
      trafficSource,
      referrerDomain,
      utmSource: item.utmSource ?? null,
      dateKey,
      occurredAt: now,
      expiresAt
    });
  }

  if (docs.length > 0) {
    await AnalyticsEvent.insertMany(docs, { ordered: false });
  }

  return {
    accepted: docs.length,
    dropped
  };
}

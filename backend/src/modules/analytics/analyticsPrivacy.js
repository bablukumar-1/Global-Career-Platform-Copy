/**
 * @fileoverview Privacy, bot-filtering, PII-scrubbing, and OD-21 country-resolution helpers
 * for Phase 6 first-party analytics.
 */

const BOT_USER_AGENT_REGEX =
  /(googlebot|bingbot|slurp|duckduckbot|baiduspider|yandexbot|semrushbot|ahrefsbot|mj12bot|dotbot|petalbot|bytespider|gptbot|claudebot|facebookexternalhit|twitterbot|linkedinbot|whatsapp|slackbot|applebot|crawler|spider|scrapy|curl\/|wget\/|python-requests|go-http-client)/i;

const SEARCH_ENGINE_DOMAINS = [
  'google.',
  'bing.',
  'duckduckgo.',
  'yahoo.',
  'yandex.',
  'baidu.',
  'ecosia.',
  'brave.'
];

const SOCIAL_DOMAINS = [
  'linkedin.',
  'facebook.',
  'fb.',
  'instagram.',
  'twitter.',
  'x.com',
  't.co',
  'reddit.',
  'youtube.',
  'youtu.be',
  't.me',
  'whatsapp.'
];

const ISO2_REGEX = /^[A-Z]{2}$/;

/**
 * Checks whether the request opts out via Do-Not-Track (`DNT: 1`) or Global Privacy Control.
 *
 * @param {import('express').Request} req
 * @returns {boolean}
 */
export function isDoNotTrackEnabled(req) {
  const dnt = String(req.headers?.dnt ?? '').trim();
  const gpc = String(req.headers?.['sec-gpc'] ?? '').trim();
  return dnt === '1' || gpc === '1';
}

/**
 * Checks whether the request User-Agent matches a known crawler/bot signature.
 *
 * @param {string | undefined} userAgent
 * @returns {boolean}
 */
export function isBotUserAgent(userAgent) {
  if (!userAgent || typeof userAgent !== 'string') {
    return true;
  }
  const trimmed = userAgent.trim();
  if (!trimmed) {
    return true;
  }
  return BOT_USER_AGENT_REGEX.test(trimmed);
}

/**
 * Resolves country code per OD-21:
 * - Reads `cf-ipcountry` / `x-country-code` ONLY when Express `trust proxy` is enabled.
 * - Never trusts direct client-supplied country headers on untrusted connections.
 * - Falls back to `activeSiteCountry` (2-letter ISO) or `'UNKNOWN'`.
 *
 * @param {import('express').Request} req
 * @param {string | null | undefined} activeSiteCountry
 * @returns {string}
 */
export function resolveVisitorCountryCode(req, activeSiteCountry) {
  const trustProxy = Boolean(req.app?.get?.('trust proxy'));

  if (trustProxy) {
    const proxyHeader =
      req.headers?.['cf-ipcountry'] ??
      req.headers?.['x-vercel-ip-country'] ??
      req.headers?.['x-country-code'];

    if (typeof proxyHeader === 'string') {
      const normalized = proxyHeader.trim().toUpperCase();
      if (ISO2_REGEX.test(normalized) && normalized !== 'XX' && normalized !== 'T1') {
        return normalized;
      }
    }
  }

  if (typeof activeSiteCountry === 'string') {
    const fallback = activeSiteCountry.trim().toUpperCase();
    if (ISO2_REGEX.test(fallback)) {
      return fallback;
    }
  }

  return 'UNKNOWN';
}

/**
 * Sanitizes a route path by stripping query strings, fragments, and capping length.
 *
 * @param {string | undefined} rawPath
 * @returns {string}
 */
export function sanitizeRoutePath(rawPath) {
  if (!rawPath || typeof rawPath !== 'string') {
    return '/';
  }
  const withoutQuery = rawPath.split('?')[0].split('#')[0].trim();
  if (!withoutQuery) {
    return '/';
  }
  const prefixed = withoutQuery.startsWith('/') ? withoutQuery : `/${withoutQuery}`;
  return prefixed.slice(0, 200);
}

/**
 * Normalizes a search keyword and scrubs email/phone PII patterns.
 *
 * @param {string | null | undefined} rawKeyword
 * @returns {string | null}
 */
export function scrubSearchKeyword(rawKeyword) {
  if (!rawKeyword || typeof rawKeyword !== 'string') {
    return null;
  }
  const cleaned = rawKeyword
    .toLowerCase()
    .replace(/\S+@\S+\.\S+/g, ' ')
    .replace(/\+?\d[\d\s-]{6,}\d/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100);

  return cleaned || null;
}

/**
 * Extracts only the hostname from a referrer URL; never stores full URLs or tokens.
 *
 * @param {string | null | undefined} rawReferrer
 * @returns {string | null}
 */
export function extractReferrerDomain(rawReferrer) {
  if (!rawReferrer || typeof rawReferrer !== 'string') {
    return null;
  }
  try {
    const parsed = new URL(rawReferrer.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.hostname.toLowerCase().replace(/^www\./, '').slice(0, 120) || null;
  } catch {
    return null;
  }
}

/**
 * Classifies traffic source from `referrerDomain` and `utmSource`.
 *
 * @param {string | null} referrerDomain
 * @param {string | null | undefined} utmSource
 * @param {string | undefined} [appHost]
 * @returns {'direct' | 'organic_search' | 'social' | 'referral' | 'internal'}
 */
export function classifyTrafficSource(referrerDomain, utmSource, appHost) {
  const utm = typeof utmSource === 'string' ? utmSource.trim().toLowerCase() : '';
  if (utm) {
    if (SOCIAL_DOMAINS.some((d) => utm.includes(d.replace('.', '')))) {
      return 'social';
    }
    if (utm.includes('google') || utm.includes('bing') || utm.includes('organic')) {
      return 'organic_search';
    }
  }

  if (!referrerDomain) {
    return 'direct';
  }

  if (appHost && referrerDomain === appHost.toLowerCase()) {
    return 'internal';
  }
  if (SEARCH_ENGINE_DOMAINS.some((d) => referrerDomain.includes(d))) {
    return 'organic_search';
  }
  if (SOCIAL_DOMAINS.some((d) => referrerDomain.includes(d))) {
    return 'social';
  }
  return 'referral';
}

/**
 * Formats a Date into UTC `YYYY-MM-DD`.
 *
 * @param {Date} date
 * @returns {string}
 */
export function toUtcDateKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

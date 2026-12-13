/**
 * @fileoverview Event-driven personalized Job Alert matching service (Phase 8.1, OD-54).
 * Creates idempotent, 90-day TTL in-app Notification records for matching AlertSubscriptions.
 * Runs independently of email digest frequency and respects OD-13 portal gating.
 */

import { AlertSubscription } from '../../models/alertSubscription.model.js';
import { Notification } from '../../models/notification.model.js';
import { getPortalAvailability } from '../portals/portals.service.js';

/**
 * Matches a newly published verified listing against active `AlertSubscription` preferences
 * and inserts idempotent `JOB_ALERT_MATCH` in-app notifications.
 *
 * @param {{
 *   portalCode: 'GOV' | 'PRIVATE' | 'FREELANCE',
 *   targetType: 'GOV_POST' | 'JOB' | 'FREELANCE_PROJECT',
 *   targetId: string | import('mongoose').Types.ObjectId,
 *   title: string,
 *   countryCode?: string | null,
 *   postType?: string | null,
 *   categoryId?: string | import('mongoose').Types.ObjectId | null,
 *   locationId?: string | import('mongoose').Types.ObjectId | null,
 *   actionRoute: string
 * }} listing
 * @returns {Promise<{ matched: number, inserted: number }>}
 */
export async function notifyMatchingSubscribers(listing) {
  const portal = await getPortalAvailability(listing.portalCode);
  if (!portal.enabled) {
    return { matched: 0, inserted: 0 };
  }

  const query = {
    isActive: true,
    $or: [{ portals: { $size: 0 } }, { portals: listing.portalCode }]
  };

  const andClauses = [];
  if (listing.countryCode) {
    const cc = String(listing.countryCode).toUpperCase();
    andClauses.push({ $or: [{ countries: { $size: 0 } }, { countries: cc }] });
  }
  if (listing.targetType === 'GOV_POST' && listing.postType) {
    andClauses.push({
      $or: [{ postTypes: { $size: 0 } }, { postTypes: String(listing.postType).toUpperCase() }]
    });
  }
  if (listing.categoryId) {
    andClauses.push({ $or: [{ categoryIds: { $size: 0 } }, { categoryIds: listing.categoryId }] });
  }
  if (listing.locationId) {
    andClauses.push({ $or: [{ locationIds: { $size: 0 } }, { locationIds: listing.locationId }] });
  }
  if (andClauses.length > 0) {
    query.$and = andClauses;
  }

  const subscriptions = await AlertSubscription.find(query)
    .select('userId keywords')
    .limit(500)
    .lean();

  const lowerTitle = String(listing.title || '').toLowerCase();
  const matchedSubs = subscriptions.filter((sub) => {
    const kw = String(sub.keywords || '').trim().toLowerCase();
    if (!kw) return true;
    const tokens = kw.split(/[,\s]+/).filter(Boolean);
    return tokens.some((t) => lowerTitle.includes(t));
  });

  if (matchedSubs.length === 0) {
    return { matched: 0, inserted: 0 };
  }

  const targetIdStr = String(listing.targetId);
  const docs = matchedSubs.map((sub) => ({
    userId: sub.userId,
    roleScope: 'CANDIDATE',
    type: 'JOB_ALERT_MATCH',
    title: `New ${listing.portalCode} Alert: ${String(listing.title).slice(0, 90)}`,
    message: `A new verified opportunity matches your alert preferences.`,
    actionRoute: listing.actionRoute,
    resourceType: listing.targetType,
    resourceId: listing.targetId,
    idempotencyKey: `alert_match:${sub.userId.toString()}:${listing.targetType}:${targetIdStr}`
  }));

  try {
    const inserted = await Notification.insertMany(docs, { ordered: false });
    return { matched: matchedSubs.length, inserted: inserted.length };
  } catch (err) {
    if (err && err.code === 11000) {
      return { matched: matchedSubs.length, inserted: err.insertedDocs?.length ?? 0 };
    }
    throw err;
  }
}

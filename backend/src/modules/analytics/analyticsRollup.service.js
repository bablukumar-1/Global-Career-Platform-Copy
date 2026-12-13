/**
 * @fileoverview Idempotent daily analytics rollup service with atomic multi-process locking (OD-50).
 * Uses `$addToSet` + `$size` so page views never inflate unique visitor counts.
 */

import crypto from 'node:crypto';
import { AnalyticsEvent } from '../../models/analyticsEvent.model.js';
import { AnalyticsRollupLock } from '../../models/analyticsRollupLock.model.js';
import { DAILY_ANALYTICS_TTL_MS, DailyAnalytics } from '../../models/dailyAnalytics.model.js';
import { toUtcDateKey } from './analyticsPrivacy.js';

const PROCESS_OWNER_ID = crypto.randomUUID();
const ROLLUP_LOCK_KEY = 'daily_analytics_rollup';
const LOCK_LEASE_MS = 2 * 60 * 1000;

/**
 * Attempts to acquire the atomic MongoDB rollup lock.
 *
 * @returns {Promise<boolean>}
 */
async function acquireRollupLock() {
  const now = new Date();
  const lockedUntil = new Date(now.getTime() + LOCK_LEASE_MS);

  try {
    const doc = await AnalyticsRollupLock.findOneAndUpdate(
      {
        lockKey: ROLLUP_LOCK_KEY,
        $or: [{ lockedUntil: { $lte: now } }, { lockedUntil: { $exists: false } }]
      },
      {
        $set: {
          lockKey: ROLLUP_LOCK_KEY,
          ownerId: PROCESS_OWNER_ID,
          lockedUntil
        }
      },
      { upsert: true, new: true }
    ).lean();

    return doc?.ownerId === PROCESS_OWNER_ID;
  } catch (err) {
    if (err && err.code === 11000) {
      return false;
    }
    throw err;
  }
}

/**
 * Releases the atomic rollup lock if held by this process.
 *
 * @returns {Promise<void>}
 */
async function releaseRollupLock() {
  await AnalyticsRollupLock.deleteOne({
    lockKey: ROLLUP_LOCK_KEY,
    ownerId: PROCESS_OWNER_ID
  });
}

/**
 * Parses a UTC `YYYY-MM-DD` string into a UTC midnight Date.
 *
 * @param {string} dateKey
 * @returns {Date}
 */
function parseUtcMidnight(dateKey) {
  return new Date(`${dateKey}T00:00:00.000Z`);
}

/**
 * Rolls up all raw `AnalyticsEvent` documents for a single UTC `dateKey` into `DailyAnalytics`.
 * Idempotent via `bulkWrite` upsert on `(dateKey, portalCode, countryCode)`.
 *
 * @param {string} dateKey
 * @param {{ skipLock?: boolean }} [options]
 * @returns {Promise<{ dateKey: string, skipped: boolean, upsertedOrModified: number }>}
 */
export async function rollupAnalyticsForDate(dateKey, options = {}) {
  const useLock = !options.skipLock;
  if (useLock) {
    const acquired = await acquireRollupLock();
    if (!acquired) {
      return { dateKey, skipped: true, upsertedOrModified: 0 };
    }
  }

  try {
    const [coreRows, searchRows, toolRows] = await Promise.all([
      AnalyticsEvent.aggregate([
        { $match: { dateKey } },
        {
          $group: {
            _id: { portalCode: '$portalCode', countryCode: '$countryCode' },
            visitorIds: { $addToSet: '$visitorId' },
            sessionIds: { $addToSet: '$sessionId' },
            newVisitorIds: {
              $addToSet: { $cond: [{ $eq: ['$isNewVisitor', true] }, '$visitorId', '$$REMOVE'] }
            },
            returningVisitorIds: {
              $addToSet: { $cond: [{ $eq: ['$isNewVisitor', false] }, '$visitorId', '$$REMOVE'] }
            },
            authSessionIds: {
              $addToSet: {
                $cond: [{ $eq: ['$isAuthenticated', true] }, '$sessionId', '$$REMOVE']
              }
            },
            pageViews: {
              $sum: { $cond: [{ $eq: ['$eventType', 'PAGE_VIEW'] }, 1, 0] }
            },
            listingViews: {
              $sum: { $cond: [{ $eq: ['$eventType', 'LISTING_VIEW'] }, 1, 0] }
            },
            applyClicksCount: {
              $sum: { $cond: [{ $eq: ['$eventType', 'APPLY_CLICK'] }, 1, 0] }
            },
            alertClicksCount: {
              $sum: { $cond: [{ $eq: ['$eventType', 'ALERT_CLICK'] }, 1, 0] }
            },
            saveItemCount: {
              $sum: { $cond: [{ $eq: ['$eventType', 'SAVE_ITEM'] }, 1, 0] }
            },
            searchCount: {
              $sum: { $cond: [{ $eq: ['$eventType', 'SEARCH'] }, 1, 0] }
            },
            toolUseCount: {
              $sum: {
                $cond: [{ $in: ['$eventType', ['TOOL_USE', 'RESUME_EXPORT']] }, 1, 0]
              }
            },
            directCount: {
              $sum: { $cond: [{ $eq: ['$trafficSource', 'direct'] }, 1, 0] }
            },
            organicCount: {
              $sum: { $cond: [{ $eq: ['$trafficSource', 'organic_search'] }, 1, 0] }
            },
            socialCount: {
              $sum: { $cond: [{ $eq: ['$trafficSource', 'social'] }, 1, 0] }
            },
            referralCount: {
              $sum: { $cond: [{ $eq: ['$trafficSource', 'referral'] }, 1, 0] }
            },
            internalCount: {
              $sum: { $cond: [{ $eq: ['$trafficSource', 'internal'] }, 1, 0] }
            }
          }
        },
        {
          $project: {
            _id: 1,
            pageViews: 1,
            listingViews: 1,
            uniqueVisitorsCount: { $size: '$visitorIds' },
            sessionsCount: { $size: '$sessionIds' },
            newVisitorsCount: { $size: '$newVisitorIds' },
            returningVisitorsCount: { $size: '$returningVisitorIds' },
            authenticatedSessionsCount: { $size: '$authSessionIds' },
            applyClicksCount: 1,
            alertClicksCount: 1,
            saveItemCount: 1,
            searchCount: 1,
            toolUseCount: 1,
            trafficSources: {
              direct: '$directCount',
              organic_search: '$organicCount',
              social: '$socialCount',
              referral: '$referralCount',
              internal: '$internalCount'
            }
          }
        }
      ]),
      AnalyticsEvent.aggregate([
        {
          $match: {
            dateKey,
            eventType: 'SEARCH',
            searchKeyword: { $nin: [null, ''] }
          }
        },
        {
          $group: {
            _id: {
              portalCode: '$portalCode',
              countryCode: '$countryCode',
              keyword: '$searchKeyword'
            },
            count: { $sum: 1 },
            zeroResultCount: {
              $sum: { $cond: [{ $eq: ['$searchResultsCount', 0] }, 1, 0] }
            }
          }
        },
        { $sort: { count: -1, '_id.keyword': 1 } }
      ]),
      AnalyticsEvent.aggregate([
        {
          $match: {
            dateKey,
            eventType: { $in: ['TOOL_USE', 'RESUME_EXPORT'] },
            toolSlug: { $nin: [null, ''] }
          }
        },
        {
          $group: {
            _id: {
              portalCode: '$portalCode',
              countryCode: '$countryCode',
              toolSlug: '$toolSlug'
            },
            count: { $sum: 1 }
          }
        },
        { $sort: { count: -1, '_id.toolSlug': 1 } }
      ])
    ]);

    if (coreRows.length === 0) {
      return { dateKey, skipped: false, upsertedOrModified: 0 };
    }

    const searchesByBucket = new Map();
    for (const row of searchRows) {
      const bucketKey = `${row._id.portalCode}::${row._id.countryCode}`;
      const list = searchesByBucket.get(bucketKey) || [];
      if (list.length < 20) {
        list.push({
          keyword: row._id.keyword,
          count: row.count,
          zeroResultCount: row.zeroResultCount
        });
        searchesByBucket.set(bucketKey, list);
      }
    }

    const toolsByBucket = new Map();
    for (const row of toolRows) {
      const bucketKey = `${row._id.portalCode}::${row._id.countryCode}`;
      const list = toolsByBucket.get(bucketKey) || [];
      if (list.length < 10) {
        list.push({
          toolSlug: row._id.toolSlug,
          count: row.count
        });
        toolsByBucket.set(bucketKey, list);
      }
    }

    const dateObj = parseUtcMidnight(dateKey);
    const rolledUpAt = new Date();
    const expiresAt = new Date(dateObj.getTime() + DAILY_ANALYTICS_TTL_MS);

    const ops = coreRows.map((row) => {
      const { portalCode, countryCode } = row._id;
      const bucketKey = `${portalCode}::${countryCode}`;
      return {
        updateOne: {
          filter: { dateKey, portalCode, countryCode },
          update: {
            $set: {
              dateKey,
              date: dateObj,
              portalCode,
              countryCode,
              pageViews: row.pageViews,
              listingViews: row.listingViews,
              uniqueVisitorsCount: row.uniqueVisitorsCount,
              sessionsCount: row.sessionsCount,
              newVisitorsCount: row.newVisitorsCount,
              returningVisitorsCount: row.returningVisitorsCount,
              authenticatedSessionsCount: row.authenticatedSessionsCount,
              applyClicksCount: row.applyClicksCount,
              alertClicksCount: row.alertClicksCount,
              saveItemCount: row.saveItemCount,
              searchCount: row.searchCount,
              toolUseCount: row.toolUseCount,
              topSearches: searchesByBucket.get(bucketKey) || [],
              trafficSources: row.trafficSources,
              topTools: toolsByBucket.get(bucketKey) || [],
              rolledUpAt,
              expiresAt
            }
          },
          upsert: true
        }
      };
    });

    const writeResult = await DailyAnalytics.bulkWrite(ops, { ordered: false });
    const count =
      (writeResult.upsertedCount || 0) +
      (writeResult.modifiedCount || 0) +
      (writeResult.matchedCount || 0);

    return { dateKey, skipped: false, upsertedOrModified: count };
  } finally {
    if (useLock) {
      await releaseRollupLock().catch(() => {});
    }
  }
}

/**
 * Lazy catch-up for completed recent UTC days (up to `lookbackDays` back) that have raw events
 * but no `DailyAnalytics` rollup yet. Protected by atomic multi-process lock.
 *
 * @param {number} [lookbackDays=7]
 * @returns {Promise<number>} Number of days rolled up
 */
export async function ensureRecentRollupsCaughtUp(lookbackDays = 7) {
  const acquired = await acquireRollupLock();
  if (!acquired) {
    return 0;
  }

  try {
    const todayKey = toUtcDateKey(new Date());
    const cutoff = new Date(Date.now() - lookbackDays * 24 * 60 * 60 * 1000);
    const cutoffKey = toUtcDateKey(cutoff);

    const [eventDateKeys, rolledDateKeys] = await Promise.all([
      AnalyticsEvent.distinct('dateKey', {
        dateKey: { $gte: cutoffKey, $lt: todayKey }
      }),
      DailyAnalytics.distinct('dateKey', {
        dateKey: { $gte: cutoffKey, $lt: todayKey }
      })
    ]);

    const rolledSet = new Set(rolledDateKeys);
    const missingKeys = eventDateKeys.filter((k) => !rolledSet.has(k)).sort();

    let rolled = 0;
    for (const dateKey of missingKeys) {
      await rollupAnalyticsForDate(dateKey, { skipLock: true });
      rolled += 1;
    }
    return rolled;
  } finally {
    await releaseRollupLock().catch(() => {});
  }
}

/**
 * Starts the built-in Node.js periodic rollup interval (hourly, `.unref()`ed).
 *
 * @returns {NodeJS.Timeout}
 */
export function startAnalyticsRollupScheduler() {
  const runTick = async () => {
    try {
      await ensureRecentRollupsCaughtUp(7);
      await rollupAnalyticsForDate(toUtcDateKey(new Date()));
    } catch (err) {
      console.error(`[ANALYTICS_ROLLUP] Periodic rollup error: ${err.message}`);
    }
  };

  const timer = setInterval(() => {
    void runTick();
  }, 60 * 60 * 1000);

  if (typeof timer.unref === 'function') {
    timer.unref();
  }

  return timer;
}

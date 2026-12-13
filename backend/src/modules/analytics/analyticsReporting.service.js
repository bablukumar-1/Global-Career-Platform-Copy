/**
 * @fileoverview Scoped analytics reporting service for Phase 6.
 * Strictly separates visitor traffic metrics from registered `User.countryCode` counts.
 * Never exposes PII, emails, phone numbers, raw IPs, or user lists.
 */

import { AnalyticsEvent } from '../../models/analyticsEvent.model.js';
import { BlogPost } from '../../models/blogPost.model.js';
import { DailyAnalytics } from '../../models/dailyAnalytics.model.js';
import { Employer } from '../../models/employer.model.js';
import { FreelanceProject } from '../../models/freelanceProject.model.js';
import { FreelanceProposal } from '../../models/freelanceProposal.model.js';
import { FreelanceReview } from '../../models/freelanceReview.model.js';
import { FreelancerProfile } from '../../models/freelancerProfile.model.js';
import { GOV_POST_TYPES, GovernmentPost } from '../../models/governmentPost.model.js';
import { JOB_PUBLICATION_STATUSES, Job } from '../../models/job.model.js';
import { JobApplication } from '../../models/jobApplication.model.js';
import { Resume } from '../../models/resume.model.js';
import { SavedItem } from '../../models/savedItem.model.js';
import { User } from '../../models/user.model.js';
import { AppError } from '../../utils/appError.js';
import { ensureRecentRollupsCaughtUp } from './analyticsRollup.service.js';
import {
  buildDateKeySeries,
  isPortalInAnalyticsScope,
  resolveAnalyticsDateWindow,
  resolveAnalyticsScope
} from './analyticsScope.js';

/**
 * Computes percentage change between current and previous periods.
 *
 * @param {number} current
 * @param {number} previous
 * @returns {number}
 */
function calcDeltaPct(current, previous) {
  if (!previous) {
    return current > 0 ? 100 : 0;
  }
  return Number((((current - previous) / previous) * 100).toFixed(1));
}

/**
 * Aggregates visitor traffic totals across `DailyAnalytics` (completed UTC days)
 * and live `AnalyticsEvent` (today UTC, if included in window) without double-counting.
 *
 * @param {{
 *   fromKey: string,
 *   toKey: string,
 *   todayKey: string,
 *   portalMatch?: any,
 *   countryMatch?: any
 * }} params
 */
async function aggregateTrafficMetrics({ fromKey, toKey, todayKey, portalMatch, countryMatch }) {
  const baseFilter = {};
  if (portalMatch) baseFilter.portalCode = portalMatch;
  if (countryMatch) baseFilter.countryCode = countryMatch;

  const includesToday = fromKey <= todayKey && toKey >= todayKey;
  const completedEndKey = includesToday && toKey >= todayKey ? prevDayKey(todayKey) : toKey;
  const hasCompletedDays = fromKey <= completedEndKey;

  const [dailyRows, todayRows] = await Promise.all([
    hasCompletedDays
      ? DailyAnalytics.aggregate([
          {
            $match: {
              ...baseFilter,
              dateKey: { $gte: fromKey, $lte: completedEndKey }
            }
          },
          {
            $group: {
              _id: null,
              pageViews: { $sum: '$pageViews' },
              listingViews: { $sum: '$listingViews' },
              uniqueVisitorsCount: { $sum: '$uniqueVisitorsCount' },
              sessionsCount: { $sum: '$sessionsCount' },
              newVisitorsCount: { $sum: '$newVisitorsCount' },
              returningVisitorsCount: { $sum: '$returningVisitorsCount' },
              authenticatedSessionsCount: { $sum: '$authenticatedSessionsCount' },
              applyClicksCount: { $sum: '$applyClicksCount' },
              alertClicksCount: { $sum: '$alertClicksCount' },
              saveItemCount: { $sum: '$saveItemCount' },
              searchCount: { $sum: '$searchCount' },
              toolUseCount: { $sum: '$toolUseCount' },
              direct: { $sum: '$trafficSources.direct' },
              organic_search: { $sum: '$trafficSources.organic_search' },
              social: { $sum: '$trafficSources.social' },
              referral: { $sum: '$trafficSources.referral' },
              internal: { $sum: '$trafficSources.internal' }
            }
          }
        ])
      : Promise.resolve([]),
    includesToday
      ? AnalyticsEvent.aggregate([
          {
            $match: {
              ...baseFilter,
              dateKey: todayKey
            }
          },
          {
            $group: {
              _id: null,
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
              pageViews: { $sum: { $cond: [{ $eq: ['$eventType', 'PAGE_VIEW'] }, 1, 0] } },
              listingViews: { $sum: { $cond: [{ $eq: ['$eventType', 'LISTING_VIEW'] }, 1, 0] } },
              applyClicksCount: { $sum: { $cond: [{ $eq: ['$eventType', 'APPLY_CLICK'] }, 1, 0] } },
              alertClicksCount: { $sum: { $cond: [{ $eq: ['$eventType', 'ALERT_CLICK'] }, 1, 0] } },
              saveItemCount: { $sum: { $cond: [{ $eq: ['$eventType', 'SAVE_ITEM'] }, 1, 0] } },
              searchCount: { $sum: { $cond: [{ $eq: ['$eventType', 'SEARCH'] }, 1, 0] } },
              toolUseCount: {
                $sum: {
                  $cond: [{ $in: ['$eventType', ['TOOL_USE', 'RESUME_EXPORT']] }, 1, 0]
                }
              },
              direct: { $sum: { $cond: [{ $eq: ['$trafficSource', 'direct'] }, 1, 0] } },
              organic_search: {
                $sum: { $cond: [{ $eq: ['$trafficSource', 'organic_search'] }, 1, 0] }
              },
              social: { $sum: { $cond: [{ $eq: ['$trafficSource', 'social'] }, 1, 0] } },
              referral: { $sum: { $cond: [{ $eq: ['$trafficSource', 'referral'] }, 1, 0] } },
              internal: { $sum: { $cond: [{ $eq: ['$trafficSource', 'internal'] }, 1, 0] } }
            }
          },
          {
            $project: {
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
              direct: 1,
              organic_search: 1,
              social: 1,
              referral: 1,
              internal: 1
            }
          }
        ])
      : Promise.resolve([])
  ]);

  const d = dailyRows[0] || {};
  const t = todayRows[0] || {};
  const sum = (k) => (d[k] || 0) + (t[k] || 0);

  return {
    pageViews: sum('pageViews'),
    listingViews: sum('listingViews'),
    uniqueVisitorsCount: sum('uniqueVisitorsCount'),
    sessionsCount: sum('sessionsCount'),
    newVisitorsCount: sum('newVisitorsCount'),
    returningVisitorsCount: sum('returningVisitorsCount'),
    authenticatedSessionsCount: sum('authenticatedSessionsCount'),
    applyClicksCount: sum('applyClicksCount'),
    alertClicksCount: sum('alertClicksCount'),
    saveItemCount: sum('saveItemCount'),
    searchCount: sum('searchCount'),
    toolUseCount: sum('toolUseCount'),
    trafficSources: {
      direct: sum('direct'),
      organic_search: sum('organic_search'),
      social: sum('social'),
      referral: sum('referral'),
      internal: sum('internal')
    }
  };
}

function prevDayKey(dateKey) {
  const dt = new Date(`${dateKey}T00:00:00.000Z`);
  return new Date(dt.getTime() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/**
 * Returns platform-wide overview KPIs with prior-period comparisons and scoped portal breakdown.
 *
 * @param {Record<string, any>} user
 * @param {Record<string, any>} query
 */
export async function getAnalyticsSummary(user, query) {
  await ensureRecentRollupsCaughtUp(7).catch(() => {});

  const scope = resolveAnalyticsScope(user, query);
  const win = resolveAnalyticsDateWindow(query);

  const userRegFilter = {
    isDeleted: false,
    createdAt: { $gte: win.fromDate, $lt: win.toDateExclusive }
  };
  const prevUserRegFilter = {
    isDeleted: false,
    createdAt: { $gte: win.prevFromDate, $lt: win.prevToDateExclusive }
  };
  if (scope.countryMatch) {
    userRegFilter.countryCode = scope.countryMatch;
    prevUserRegFilter.countryCode = scope.countryMatch;
  }

  const portalMatchFilter = {};
  if (scope.portalMatch) portalMatchFilter.portalCode = scope.portalMatch;
  if (scope.countryMatch) portalMatchFilter.countryCode = scope.countryMatch;

  const [current, previous, newRegistrations, prevRegistrations, portalRowsToday, portalRowsDaily] =
    await Promise.all([
      aggregateTrafficMetrics({
        fromKey: win.fromKey,
        toKey: win.toKey,
        todayKey: win.todayKey,
        portalMatch: scope.portalMatch,
        countryMatch: scope.countryMatch
      }),
      aggregateTrafficMetrics({
        fromKey: win.prevFromKey,
        toKey: win.prevToKey,
        todayKey: win.todayKey,
        portalMatch: scope.portalMatch,
        countryMatch: scope.countryMatch
      }),
      User.countDocuments(userRegFilter),
      User.countDocuments(prevUserRegFilter),
      win.includesToday
        ? AnalyticsEvent.aggregate([
            { $match: { ...portalMatchFilter, dateKey: win.todayKey } },
            {
              $group: {
                _id: '$portalCode',
                visitorIds: { $addToSet: '$visitorId' },
                pageViews: { $sum: { $cond: [{ $eq: ['$eventType', 'PAGE_VIEW'] }, 1, 0] } },
                applyClicksCount: {
                  $sum: { $cond: [{ $eq: ['$eventType', 'APPLY_CLICK'] }, 1, 0] }
                }
              }
            },
            {
              $project: {
                _id: 1,
                pageViews: 1,
                uniqueVisitorsCount: { $size: '$visitorIds' },
                applyClicksCount: 1
              }
            }
          ])
        : Promise.resolve([]),
      DailyAnalytics.aggregate([
        {
          $match: {
            ...portalMatchFilter,
            dateKey: {
              $gte: win.fromKey,
              $lte: win.includesToday ? prevDayKey(win.todayKey) : win.toKey
            }
          }
        },
        {
          $group: {
            _id: '$portalCode',
            pageViews: { $sum: '$pageViews' },
            uniqueVisitorsCount: { $sum: '$uniqueVisitorsCount' },
            applyClicksCount: { $sum: '$applyClicksCount' }
          }
        }
      ])
    ]);

  const portalMap = new Map();
  for (const row of [...portalRowsDaily, ...portalRowsToday]) {
    const existing = portalMap.get(row._id) || {
      portalCode: row._id,
      pageViews: 0,
      uniqueVisitorsCount: 0,
      applyClicksCount: 0
    };
    existing.pageViews += row.pageViews || 0;
    existing.uniqueVisitorsCount += row.uniqueVisitorsCount || 0;
    existing.applyClicksCount += row.applyClicksCount || 0;
    portalMap.set(row._id, existing);
  }

  return {
    window: {
      preset: win.preset,
      fromKey: win.fromKey,
      toKey: win.toKey,
      prevFromKey: win.prevFromKey,
      prevToKey: win.prevToKey,
      days: win.days
    },
    scope: {
      isOwner: scope.isOwner,
      allowedPortals: scope.allowedPortals,
      allowedCountries: scope.allowedCountries
    },
    kpis: {
      pageViews: {
        current: current.pageViews,
        previous: previous.pageViews,
        deltaPct: calcDeltaPct(current.pageViews, previous.pageViews)
      },
      uniqueVisitors: {
        current: current.uniqueVisitorsCount,
        previous: previous.uniqueVisitorsCount,
        deltaPct: calcDeltaPct(current.uniqueVisitorsCount, previous.uniqueVisitorsCount)
      },
      sessions: {
        current: current.sessionsCount,
        previous: previous.sessionsCount,
        deltaPct: calcDeltaPct(current.sessionsCount, previous.sessionsCount)
      },
      applyClicks: {
        current: current.applyClicksCount,
        previous: previous.applyClicksCount,
        deltaPct: calcDeltaPct(current.applyClicksCount, previous.applyClicksCount)
      },
      saves: {
        current: current.saveItemCount,
        previous: previous.saveItemCount,
        deltaPct: calcDeltaPct(current.saveItemCount, previous.saveItemCount)
      },
      searches: {
        current: current.searchCount,
        previous: previous.searchCount,
        deltaPct: calcDeltaPct(current.searchCount, previous.searchCount)
      },
      registeredUsers: {
        current: newRegistrations,
        previous: prevRegistrations,
        deltaPct: calcDeltaPct(newRegistrations, prevRegistrations)
      }
    },
    visitorsBreakdown: {
      newVisitorsCount: current.newVisitorsCount,
      returningVisitorsCount: current.returningVisitorsCount,
      authenticatedSessionsCount: current.authenticatedSessionsCount,
      listingViews: current.listingViews,
      alertClicksCount: current.alertClicksCount,
      toolUseCount: current.toolUseCount
    },
    trafficSources: current.trafficSources,
    portalBreakdown: Array.from(portalMap.values()).sort((a, b) => b.pageViews - a.pageViews)
  };
}

/**
 * Returns daily time-series trends across the requested window.
 *
 * @param {Record<string, any>} user
 * @param {Record<string, any>} query
 */
export async function getAnalyticsTrends(user, query) {
  const scope = resolveAnalyticsScope(user, query);
  const win = resolveAnalyticsDateWindow(query);

  const matchFilter = {};
  if (scope.portalMatch) matchFilter.portalCode = scope.portalMatch;
  if (scope.countryMatch) matchFilter.countryCode = scope.countryMatch;

  const userRegMatch = {
    isDeleted: false,
    createdAt: { $gte: win.fromDate, $lt: win.toDateExclusive }
  };
  if (scope.countryMatch) userRegMatch.countryCode = scope.countryMatch;

  const [dailyRows, todayRows, regRows] = await Promise.all([
    DailyAnalytics.aggregate([
      {
        $match: {
          ...matchFilter,
          dateKey: {
            $gte: win.fromKey,
            $lte: win.includesToday ? prevDayKey(win.todayKey) : win.toKey
          }
        }
      },
      {
        $group: {
          _id: '$dateKey',
          pageViews: { $sum: '$pageViews' },
          uniqueVisitorsCount: { $sum: '$uniqueVisitorsCount' },
          sessionsCount: { $sum: '$sessionsCount' },
          applyClicksCount: { $sum: '$applyClicksCount' },
          searchCount: { $sum: '$searchCount' }
        }
      }
    ]),
    win.includesToday
      ? AnalyticsEvent.aggregate([
          { $match: { ...matchFilter, dateKey: win.todayKey } },
          {
            $group: {
              _id: '$dateKey',
              visitorIds: { $addToSet: '$visitorId' },
              sessionIds: { $addToSet: '$sessionId' },
              pageViews: { $sum: { $cond: [{ $eq: ['$eventType', 'PAGE_VIEW'] }, 1, 0] } },
              applyClicksCount: {
                $sum: { $cond: [{ $eq: ['$eventType', 'APPLY_CLICK'] }, 1, 0] }
              },
              searchCount: { $sum: { $cond: [{ $eq: ['$eventType', 'SEARCH'] }, 1, 0] } }
            }
          },
          {
            $project: {
              _id: 1,
              pageViews: 1,
              uniqueVisitorsCount: { $size: '$visitorIds' },
              sessionsCount: { $size: '$sessionIds' },
              applyClicksCount: 1,
              searchCount: 1
            }
          }
        ])
      : Promise.resolve([]),
    User.aggregate([
      { $match: userRegMatch },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'UTC' } },
          count: { $sum: 1 }
        }
      }
    ])
  ]);

  const trafficByDay = new Map();
  for (const row of [...dailyRows, ...todayRows]) {
    trafficByDay.set(row._id, row);
  }
  const regsByDay = new Map(regRows.map((r) => [r._id, r.count]));

  const series = buildDateKeySeries(win.fromDate, win.days).map((dateKey) => {
    const t = trafficByDay.get(dateKey) || {};
    return {
      dateKey,
      pageViews: t.pageViews || 0,
      uniqueVisitorsCount: t.uniqueVisitorsCount || 0,
      sessionsCount: t.sessionsCount || 0,
      applyClicksCount: t.applyClicksCount || 0,
      searchCount: t.searchCount || 0,
      newRegistrations: regsByDay.get(dateKey) || 0
    };
  });

  return {
    window: { fromKey: win.fromKey, toKey: win.toKey, days: win.days },
    series
  };
}

/**
 * Government Jobs portal analytics (OD-48 scoped).
 */
export async function getGovPortalAnalytics(user, query) {
  if (!isPortalInAnalyticsScope(user, 'GOV')) {
    throw new AppError('GOV portal is outside your delegated analytics scope', 403, 'FORBIDDEN');
  }
  const scope = resolveAnalyticsScope(user, { ...query, portalCode: 'GOV' });
  const win = resolveAnalyticsDateWindow(query);

  const postMatch = { isDeleted: false };
  if (scope.countryMatch) postMatch.countryCode = scope.countryMatch;
  const now = new Date();

  const [traffic, postAgg, savesCount] = await Promise.all([
    aggregateTrafficMetrics({
      fromKey: win.fromKey,
      toKey: win.toKey,
      todayKey: win.todayKey,
      portalMatch: 'GOV',
      countryMatch: scope.countryMatch
    }),
    GovernmentPost.aggregate([
      { $match: postMatch },
      {
        $facet: {
          total: [{ $count: 'count' }],
          byPostType: [{ $group: { _id: '$postType', count: { $sum: 1 } } }],
          byStatus: [{ $group: { _id: '$verificationStatus', count: { $sum: 1 } } }],
          activePublished: [
            {
              $match: {
                verificationStatus: 'PUBLISHED',
                $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }]
              }
            },
            { $count: 'count' }
          ],
          expired: [
            {
              $match: {
                $or: [
                  { verificationStatus: 'EXPIRED' },
                  { verificationStatus: 'PUBLISHED', expiresAt: { $lte: now } }
                ]
              }
            },
            { $count: 'count' }
          ]
        }
      }
    ]),
    SavedItem.countDocuments({
      isDeleted: false,
      itemType: 'GOV_POST',
      savedAt: { $gte: win.fromDate, $lt: win.toDateExclusive }
    })
  ]);

  const g = postAgg[0] || {};
  const byTypeMap = Object.fromEntries(GOV_POST_TYPES.map((t) => [t, 0]));
  for (const r of g.byPostType || []) {
    if (r._id in byTypeMap) byTypeMap[r._id] = r.count;
  }

  return {
    portalCode: 'GOV',
    traffic,
    savesInWindow: savesCount,
    listings: {
      total: g.total?.[0]?.count ?? 0,
      activePublished: g.activePublished?.[0]?.count ?? 0,
      expired: g.expired?.[0]?.count ?? 0,
      byPostType: byTypeMap,
      byStatus: Object.fromEntries((g.byStatus || []).map((r) => [r._id, r.count]))
    }
  };
}

/**
 * Private Jobs & Employer funnel analytics (OD-48 scoped).
 */
export async function getPrivateJobsAnalytics(user, query) {
  if (!isPortalInAnalyticsScope(user, 'PRIVATE')) {
    throw new AppError('PRIVATE portal is outside your delegated analytics scope', 403, 'FORBIDDEN');
  }
  const scope = resolveAnalyticsScope(user, { ...query, portalCode: 'PRIVATE' });
  const win = resolveAnalyticsDateWindow(query);

  const jobMatch = { isDeleted: false };
  if (scope.countryMatch) jobMatch.countryCode = scope.countryMatch;

  const [traffic, jobAgg, appAgg, employerCount, savesCount] = await Promise.all([
    aggregateTrafficMetrics({
      fromKey: win.fromKey,
      toKey: win.toKey,
      todayKey: win.todayKey,
      portalMatch: 'PRIVATE',
      countryMatch: scope.countryMatch
    }),
    Job.aggregate([
      { $match: jobMatch },
      {
        $facet: {
          total: [{ $count: 'count' }],
          byStatus: [{ $group: { _id: '$publicationStatus', count: { $sum: 1 } } }],
          totalApplyClicks: [
            { $group: { _id: null, count: { $sum: { $ifNull: ['$applyClickCount', 0] } } } }
          ]
        }
      }
    ]),
    JobApplication.aggregate([
      {
        $match: {
          isDeleted: false,
          createdAt: { $gte: win.fromDate, $lt: win.toDateExclusive }
        }
      },
      {
        $facet: {
          internalSubmitted: [
            { $match: { applyMode: 'INTERNAL', status: 'SUBMITTED' } },
            { $count: 'count' }
          ],
          externalOpened: [
            { $match: { applyMode: 'EXTERNAL', status: 'APPLICATION_LINK_OPENED' } },
            { $count: 'count' }
          ]
        }
      }
    ]),
    Employer.countDocuments({ isDeleted: false }),
    SavedItem.countDocuments({
      isDeleted: false,
      itemType: 'JOB',
      savedAt: { $gte: win.fromDate, $lt: win.toDateExclusive }
    })
  ]);

  const j = jobAgg[0] || {};
  const a = appAgg[0] || {};
  const byStatus = Object.fromEntries(JOB_PUBLICATION_STATUSES.map((s) => [s, 0]));
  for (const r of j.byStatus || []) {
    if (r._id in byStatus) byStatus[r._id] = r.count;
  }

  return {
    portalCode: 'PRIVATE',
    traffic,
    savesInWindow: savesCount,
    employersTotal: employerCount,
    listings: {
      total: j.total?.[0]?.count ?? 0,
      byStatus,
      cumulativeExternalApplyClicks: j.totalApplyClicks?.[0]?.count ?? 0
    },
    applicationsInWindow: {
      internalSubmitted: a.internalSubmitted?.[0]?.count ?? 0,
      externalLinksOpened: a.externalOpened?.[0]?.count ?? 0
    }
  };
}

/**
 * Freelancing Marketplace analytics (OD-48 scoped).
 */
export async function getFreelancePortalAnalytics(user, query) {
  if (!isPortalInAnalyticsScope(user, 'FREELANCE')) {
    throw new AppError(
      'FREELANCE portal is outside your delegated analytics scope',
      403,
      'FORBIDDEN'
    );
  }
  const scope = resolveAnalyticsScope(user, { ...query, portalCode: 'FREELANCE' });
  const win = resolveAnalyticsDateWindow(query);

  const projectMatch = { isDeleted: false };
  const profileMatch = { isDeleted: false };
  if (scope.countryMatch) {
    projectMatch.countryCode = scope.countryMatch;
    profileMatch.countryCode = scope.countryMatch;
  }

  const [traffic, profileAgg, projectAgg, proposalAgg, reviewAgg, savesCount] = await Promise.all([
    aggregateTrafficMetrics({
      fromKey: win.fromKey,
      toKey: win.toKey,
      todayKey: win.todayKey,
      portalMatch: 'FREELANCE',
      countryMatch: scope.countryMatch
    }),
    FreelancerProfile.aggregate([
      { $match: profileMatch },
      { $group: { _id: '$moderationStatus', count: { $sum: 1 } } }
    ]),
    FreelanceProject.aggregate([
      { $match: projectMatch },
      {
        $facet: {
          byStatus: [{ $group: { _id: '$projectStatus', count: { $sum: 1 } } }],
          disputed: [{ $match: { lifecycleStage: 'DISPUTED' } }, { $count: 'count' }]
        }
      }
    ]),
    FreelanceProposal.aggregate([
      { $match: { isDeleted: false } },
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]),
    FreelanceReview.aggregate([
      { $match: { isDeleted: false } },
      { $group: { _id: '$blindStatus', count: { $sum: 1 } } }
    ]),
    SavedItem.countDocuments({
      isDeleted: false,
      itemType: 'FREELANCE_PROJECT',
      savedAt: { $gte: win.fromDate, $lt: win.toDateExclusive }
    })
  ]);

  const p = projectAgg[0] || {};
  return {
    portalCode: 'FREELANCE',
    traffic,
    savesInWindow: savesCount,
    profilesByModeration: Object.fromEntries(profileAgg.map((r) => [r._id, r.count])),
    projectsByStatus: Object.fromEntries((p.byStatus || []).map((r) => [r._id, r.count])),
    disputedProjects: p.disputed?.[0]?.count ?? 0,
    proposalsByStatus: Object.fromEntries(proposalAgg.map((r) => [r._id, r.count])),
    reviewsByBlindStatus: Object.fromEntries(reviewAgg.map((r) => [r._id, r.count]))
  };
}

/**
 * Career Tools & Career Blog analytics (OD-48 scoped to TOOLS and/or BLOG).
 */
export async function getToolsAndBlogAnalytics(user, query) {
  const canTools = isPortalInAnalyticsScope(user, 'TOOLS');
  const canBlog = isPortalInAnalyticsScope(user, 'BLOG');
  if (!canTools && !canBlog) {
    throw new AppError(
      'Neither TOOLS nor BLOG is within your delegated analytics scope',
      403,
      'FORBIDDEN'
    );
  }

  const scope = resolveAnalyticsScope(user, query);
  const win = resolveAnalyticsDateWindow(query);

  let toolsData = null;
  if (canTools) {
    const [toolsTraffic, totalResumes, toolEventsToday, toolEventsDaily] = await Promise.all([
      aggregateTrafficMetrics({
        fromKey: win.fromKey,
        toKey: win.toKey,
        todayKey: win.todayKey,
        portalMatch: 'TOOLS',
        countryMatch: scope.countryMatch
      }),
      Resume.countDocuments({ isDeleted: false }),
      win.includesToday
        ? AnalyticsEvent.aggregate([
            {
              $match: {
                dateKey: win.todayKey,
                eventType: { $in: ['TOOL_USE', 'RESUME_EXPORT'] },
                toolSlug: { $nin: [null, ''] },
                ...(scope.countryMatch ? { countryCode: scope.countryMatch } : {})
              }
            },
            { $group: { _id: '$toolSlug', count: { $sum: 1 } } }
          ])
        : Promise.resolve([]),
      DailyAnalytics.aggregate([
        {
          $match: {
            portalCode: 'TOOLS',
            dateKey: {
              $gte: win.fromKey,
              $lte: win.includesToday ? prevDayKey(win.todayKey) : win.toKey
            },
            ...(scope.countryMatch ? { countryCode: scope.countryMatch } : {})
          }
        },
        { $unwind: '$topTools' },
        { $group: { _id: '$topTools.toolSlug', count: { $sum: '$topTools.count' } } }
      ])
    ]);

    const toolMap = new Map();
    for (const r of [...toolEventsDaily, ...toolEventsToday]) {
      toolMap.set(r._id, (toolMap.get(r._id) || 0) + r.count);
    }

    toolsData = {
      traffic: toolsTraffic,
      totalResumes,
      usageByTool: Array.from(toolMap.entries())
        .map(([toolSlug, count]) => ({ toolSlug, count }))
        .sort((a, b) => b.count - a.count)
    };
  }

  let blogData = null;
  if (canBlog) {
    const blogMatch = { isDeleted: false };
    if (scope.countryMatch) blogMatch.countryCode = scope.countryMatch;

    const [blogTraffic, blogAgg, topArticles, blogSaves] = await Promise.all([
      aggregateTrafficMetrics({
        fromKey: win.fromKey,
        toKey: win.toKey,
        todayKey: win.todayKey,
        portalMatch: 'BLOG',
        countryMatch: scope.countryMatch
      }),
      BlogPost.aggregate([
        { $match: blogMatch },
        {
          $facet: {
            byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
            totalViews: [
              { $group: { _id: null, count: { $sum: { $ifNull: ['$viewCount', 0] } } } }
            ]
          }
        }
      ]),
      BlogPost.find({ ...blogMatch, status: 'PUBLISHED' })
        .select('title slug countryCode viewCount publishedAt')
        .sort({ viewCount: -1, publishedAt: -1 })
        .limit(10)
        .lean(),
      SavedItem.countDocuments({
        isDeleted: false,
        itemType: 'BLOG_POST',
        savedAt: { $gte: win.fromDate, $lt: win.toDateExclusive }
      })
    ]);

    const b = blogAgg[0] || {};
    blogData = {
      traffic: blogTraffic,
      savesInWindow: blogSaves,
      totalArticleViews: b.totalViews?.[0]?.count ?? 0,
      byStatus: Object.fromEntries((b.byStatus || []).map((r) => [r._id, r.count])),
      topArticles: topArticles.map((a) => ({
        title: a.title,
        slug: a.slug,
        countryCode: a.countryCode,
        viewCount: a.viewCount || 0
      }))
    };
  }

  return { tools: toolsData, blog: blogData };
}

/**
 * Returns strictly separated Visitor Countries vs Registered User Countries (OD-11 & OD-21).
 *
 * @param {Record<string, any>} user
 * @param {Record<string, any>} query
 */
export async function getCountryAnalytics(user, query) {
  const scope = resolveAnalyticsScope(user, query);
  const win = resolveAnalyticsDateWindow(query);

  const trafficFilter = {};
  if (scope.portalMatch) trafficFilter.portalCode = scope.portalMatch;
  if (scope.countryMatch) trafficFilter.countryCode = scope.countryMatch;

  const userTotalFilter = { isDeleted: false };
  const userWindowFilter = {
    isDeleted: false,
    createdAt: { $gte: win.fromDate, $lt: win.toDateExclusive }
  };
  if (scope.countryMatch) {
    userTotalFilter.countryCode = scope.countryMatch;
    userWindowFilter.countryCode = scope.countryMatch;
  }

  const [dailyVisitorRows, todayVisitorRows, userTotalRows, userWindowRows] = await Promise.all([
    DailyAnalytics.aggregate([
      {
        $match: {
          ...trafficFilter,
          dateKey: {
            $gte: win.fromKey,
            $lte: win.includesToday ? prevDayKey(win.todayKey) : win.toKey
          }
        }
      },
      {
        $group: {
          _id: '$countryCode',
          uniqueVisitorsCount: { $sum: '$uniqueVisitorsCount' },
          sessionsCount: { $sum: '$sessionsCount' },
          pageViews: { $sum: '$pageViews' },
          applyClicksCount: { $sum: '$applyClicksCount' }
        }
      }
    ]),
    win.includesToday
      ? AnalyticsEvent.aggregate([
          { $match: { ...trafficFilter, dateKey: win.todayKey } },
          {
            $group: {
              _id: '$countryCode',
              visitorIds: { $addToSet: '$visitorId' },
              sessionIds: { $addToSet: '$sessionId' },
              pageViews: { $sum: { $cond: [{ $eq: ['$eventType', 'PAGE_VIEW'] }, 1, 0] } },
              applyClicksCount: {
                $sum: { $cond: [{ $eq: ['$eventType', 'APPLY_CLICK'] }, 1, 0] }
              }
            }
          },
          {
            $project: {
              _id: 1,
              uniqueVisitorsCount: { $size: '$visitorIds' },
              sessionsCount: { $size: '$sessionIds' },
              pageViews: 1,
              applyClicksCount: 1
            }
          }
        ])
      : Promise.resolve([]),
    User.aggregate([
      { $match: userTotalFilter },
      {
        $group: {
          _id: { $ifNull: ['$countryCode', 'UNSPECIFIED'] },
          totalUsers: { $sum: 1 }
        }
      }
    ]),
    User.aggregate([
      { $match: userWindowFilter },
      {
        $group: {
          _id: { $ifNull: ['$countryCode', 'UNSPECIFIED'] },
          newRegistrations: { $sum: 1 }
        }
      }
    ])
  ]);

  const visitorMap = new Map();
  for (const r of [...dailyVisitorRows, ...todayVisitorRows]) {
    const cur = visitorMap.get(r._id) || {
      countryCode: r._id,
      uniqueVisitorsCount: 0,
      sessionsCount: 0,
      pageViews: 0,
      applyClicksCount: 0
    };
    cur.uniqueVisitorsCount += r.uniqueVisitorsCount || 0;
    cur.sessionsCount += r.sessionsCount || 0;
    cur.pageViews += r.pageViews || 0;
    cur.applyClicksCount += r.applyClicksCount || 0;
    visitorMap.set(r._id, cur);
  }

  const regMap = new Map();
  for (const r of userTotalRows) {
    regMap.set(r._id, { countryCode: r._id, totalUsers: r.totalUsers, newRegistrations: 0 });
  }
  for (const r of userWindowRows) {
    const cur = regMap.get(r._id) || { countryCode: r._id, totalUsers: 0, newRegistrations: 0 };
    cur.newRegistrations += r.newRegistrations;
    regMap.set(r._id, cur);
  }

  return {
    window: { fromKey: win.fromKey, toKey: win.toKey },
    visitorCountries: Array.from(visitorMap.values()).sort(
      (a, b) => b.uniqueVisitorsCount - a.uniqueVisitorsCount
    ),
    registeredUserCountries: Array.from(regMap.values()).sort(
      (a, b) => b.totalUsers - a.totalUsers
    )
  };
}

/**
 * Returns popular search keywords and zero-result search gaps (scoped by portal & country).
 *
 * @param {Record<string, any>} user
 * @param {Record<string, any>} query
 */
export async function getSearchAnalytics(user, query) {
  const scope = resolveAnalyticsScope(user, query);
  const win = resolveAnalyticsDateWindow(query);
  const limit = Number(query.limit) || 15;

  const filter = {};
  if (scope.portalMatch) filter.portalCode = scope.portalMatch;
  if (scope.countryMatch) filter.countryCode = scope.countryMatch;

  const [dailySearchRows, todaySearchRows] = await Promise.all([
    DailyAnalytics.aggregate([
      {
        $match: {
          ...filter,
          dateKey: {
            $gte: win.fromKey,
            $lte: win.includesToday ? prevDayKey(win.todayKey) : win.toKey
          }
        }
      },
      { $unwind: '$topSearches' },
      {
        $group: {
          _id: '$topSearches.keyword',
          count: { $sum: '$topSearches.count' },
          zeroResultCount: { $sum: '$topSearches.zeroResultCount' }
        }
      }
    ]),
    win.includesToday
      ? AnalyticsEvent.aggregate([
          {
            $match: {
              ...filter,
              dateKey: win.todayKey,
              eventType: 'SEARCH',
              searchKeyword: { $nin: [null, ''] }
            }
          },
          {
            $group: {
              _id: '$searchKeyword',
              count: { $sum: 1 },
              zeroResultCount: {
                $sum: { $cond: [{ $eq: ['$searchResultsCount', 0] }, 1, 0] }
              }
            }
          }
        ])
      : Promise.resolve([])
  ]);

  const kwMap = new Map();
  for (const r of [...dailySearchRows, ...todaySearchRows]) {
    const cur = kwMap.get(r._id) || { keyword: r._id, count: 0, zeroResultCount: 0 };
    cur.count += r.count || 0;
    cur.zeroResultCount += r.zeroResultCount || 0;
    kwMap.set(r._id, cur);
  }

  const all = Array.from(kwMap.values());
  return {
    window: { fromKey: win.fromKey, toKey: win.toKey },
    topKeywords: [...all].sort((a, b) => b.count - a.count).slice(0, limit),
    zeroResultKeywords: all
      .filter((k) => k.zeroResultCount > 0)
      .sort((a, b) => b.zeroResultCount - a.zeroResultCount)
      .slice(0, limit)
  };
}

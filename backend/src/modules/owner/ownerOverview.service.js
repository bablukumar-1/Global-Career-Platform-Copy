import { AuditLog } from '../../models/auditLog.model.js';
import { BlogPost } from '../../models/blogPost.model.js';
import { FreelanceProject } from '../../models/freelanceProject.model.js';
import { FreelanceProposal } from '../../models/freelanceProposal.model.js';
import { FreelanceReview } from '../../models/freelanceReview.model.js';
import { FreelancerProfile } from '../../models/freelancerProfile.model.js';
import { GOV_POST_TYPES, GOV_VERIFICATION_STATUSES, GovernmentPost } from '../../models/governmentPost.model.js';
import { JOB_PUBLICATION_STATUSES, Job } from '../../models/job.model.js';
import { JobApplication } from '../../models/jobApplication.model.js';
import { Resume } from '../../models/resume.model.js';
import { User } from '../../models/user.model.js';
import { ALL_ROLES } from '../rbac/rbac.constants.js';

/**
 * Maps an aggregation `[{ _id, count }]` result into a zero-filled key map.
 *
 * @param {Array<{ _id: string, count: number }>} rows
 * @param {readonly string[]} keys
 * @returns {Record<string, number>}
 */
function toZeroFilledMap(rows, keys) {
  const result = Object.fromEntries(keys.map((k) => [k, 0]));
  for (const row of rows || []) {
    if (row._id && Object.prototype.hasOwnProperty.call(result, row._id)) {
      result[row._id] = row.count;
    }
  }
  return result;
}

/**
 * Computes real-time platform overview metrics using bounded MongoDB `$facet` aggregations.
 * Strictly Owner-only; never exposes passwords, tokens, or sensitive audit payloads.
 *
 * @param {{ days?: '7' | '30' | '90' | 'all' }} [filters]
 * @returns {Promise<Record<string, unknown>>}
 */
export async function getOwnerPlatformOverview(filters = {}) {
  const days = filters.days || 'all';
  const now = new Date();
  const cutoff =
    days !== 'all' ? new Date(now.getTime() - Number(days) * 24 * 60 * 60 * 1000) : null;

  const recentUserQuery = { isDeleted: false };
  const recentAuditQuery = {};
  if (cutoff) {
    recentUserQuery.createdAt = { $gte: cutoff };
    recentAuditQuery.createdAt = { $gte: cutoff };
  }

  const [
    userAgg,
    govAgg,
    jobAgg,
    appAgg,
    recentUsers,
    recentAudits,
    flProfileAgg,
    flProjectAgg,
    flProposalAgg,
    flReviewAgg,
    resumeTotalCount,
    blogAgg
  ] = await Promise.all([
    User.aggregate([
      { $match: { isDeleted: false } },
      {
        $facet: {
          total: [{ $count: 'count' }],
          byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
          byRole: [{ $group: { _id: '$roleCode', count: { $sum: 1 } } }],
          byCountry: [
            {
              $group: {
                _id: { $ifNull: ['$countryCode', 'UNSPECIFIED'] },
                count: { $sum: 1 }
              }
            },
            { $sort: { count: -1, _id: 1 } },
            { $limit: 20 }
          ]
        }
      }
    ]),
    GovernmentPost.aggregate([
      { $match: { isDeleted: false } },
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
    Job.aggregate([
      { $match: { isDeleted: false } },
      {
        $facet: {
          total: [{ $count: 'count' }],
          byStatus: [{ $group: { _id: '$publicationStatus', count: { $sum: 1 } } }],
          pendingVerification: [
            {
              $match: {
                $or: [{ verificationStatus: 'PENDING' }, { publicationStatus: 'PENDING_REVIEW' }]
              }
            },
            { $count: 'count' }
          ],
          activePublished: [
            {
              $match: {
                publicationStatus: 'PUBLISHED',
                verificationStatus: 'VERIFIED',
                $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }]
              }
            },
            { $count: 'count' }
          ],
          expired: [
            {
              $match: {
                $or: [
                  { publicationStatus: 'EXPIRED' },
                  { publicationStatus: 'PUBLISHED', expiresAt: { $lte: now } }
                ]
              }
            },
            { $count: 'count' }
          ],
          totalApplyClicks: [
            { $group: { _id: null, count: { $sum: { $ifNull: ['$applyClickCount', 0] } } } }
          ]
        }
      }
    ]),
    JobApplication.aggregate([
      { $match: { isDeleted: false } },
      {
        $facet: {
          submittedInternal: [
            { $match: { applyMode: 'INTERNAL', status: 'SUBMITTED' } },
            { $count: 'count' }
          ],
          externalLinksOpened: [
            { $match: { applyMode: 'EXTERNAL', status: 'APPLICATION_LINK_OPENED' } },
            { $count: 'count' }
          ]
        }
      }
    ]),
    User.find(recentUserQuery)
      .select('fullName email roleCode status countryCode isEmailVerified createdAt')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean(),
    AuditLog.find(recentAuditQuery)
      .select('actorRole action resourceType resourceId status createdAt')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean(),
    FreelancerProfile.aggregate([
      { $match: { isDeleted: false } },
      { $group: { _id: '$moderationStatus', count: { $sum: 1 } } }
    ]),
    FreelanceProject.aggregate([
      { $match: { isDeleted: false } },
      {
        $facet: {
          byModeration: [{ $group: { _id: '$moderationStatus', count: { $sum: 1 } } }],
          byProjectStatus: [{ $group: { _id: '$projectStatus', count: { $sum: 1 } } }],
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
    Resume.countDocuments({ isDeleted: false }),
    BlogPost.aggregate([
      { $match: { isDeleted: false } },
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ])
  ]);

  const u = userAgg[0] || {};
  const g = govAgg[0] || {};
  const j = jobAgg[0] || {};
  const a = appAgg[0] || {};

  const userByStatus = toZeroFilledMap(u.byStatus, ['ACTIVE', 'SUSPENDED']);
  const userByRole = toZeroFilledMap(u.byRole, ALL_ROLES);
  const govByType = toZeroFilledMap(g.byPostType, GOV_POST_TYPES);
  const govByStatus = toZeroFilledMap(g.byStatus, GOV_VERIFICATION_STATUSES);
  const jobByStatus = toZeroFilledMap(j.byStatus, JOB_PUBLICATION_STATUSES);

  const govTotal = g.total?.[0]?.count ?? 0;
  const govActivePublished = g.activePublished?.[0]?.count ?? 0;
  const govExpired = g.expired?.[0]?.count ?? 0;

  const jobTotal = j.total?.[0]?.count ?? 0;
  const jobPendingVerification = j.pendingVerification?.[0]?.count ?? 0;
  const jobActivePublished = j.activePublished?.[0]?.count ?? 0;
  const jobExpired = j.expired?.[0]?.count ?? 0;
  const externalApplyClicks = j.totalApplyClicks?.[0]?.count ?? 0;

  const submittedInternalApplications = a.submittedInternal?.[0]?.count ?? 0;
  const externalLinksOpened = a.externalLinksOpened?.[0]?.count ?? 0;

  const flProfiles = toZeroFilledMap(flProfileAgg, ['PENDING_REVIEW', 'APPROVED', 'REJECTED', 'HIDDEN']);
  const fp = flProjectAgg[0] || {};
  const flProjectsByMod = toZeroFilledMap(fp.byModeration, ['DRAFT', 'PENDING_REVIEW', 'APPROVED', 'REJECTED', 'HIDDEN']);
  const flProjectsByStatus = toZeroFilledMap(fp.byProjectStatus, ['OPEN', 'IN_PROGRESS', 'COMPLETED', 'CLOSED', 'CANCELLED']);
  const flProposals = toZeroFilledMap(flProposalAgg, ['SUBMITTED', 'SHORTLISTED', 'ACCEPTED', 'REJECTED', 'WITHDRAWN']);
  const flReviews = toZeroFilledMap(flReviewAgg, ['BLIND_PENDING', 'PUBLISHED', 'HIDDEN']);
  const blogByStatus = toZeroFilledMap(blogAgg, ['DRAFT', 'SCHEDULED', 'PUBLISHED', 'ARCHIVED']);
  const blogTotal = Object.values(blogByStatus).reduce((sum, v) => sum + v, 0);

  const freelanceTotalProjects = Object.values(flProjectsByStatus).reduce((sum, v) => sum + v, 0);
  const freelancePendingMod = flProfiles.PENDING_REVIEW + flProjectsByMod.PENDING_REVIEW;

  return {
    generatedAt: now.toISOString(),
    windowDays: days,
    users: {
      total: u.total?.[0]?.count ?? 0,
      active: userByStatus.ACTIVE,
      suspended: userByStatus.SUSPENDED,
      byRole: userByRole,
      byCountry: (u.byCountry || []).map((row) => ({
        countryCode: row._id,
        count: row.count
      }))
    },
    govPosts: {
      total: govTotal,
      activePublished: govActivePublished,
      expired: govExpired,
      pendingVerification: govByStatus.PENDING_VERIFICATION,
      byPostType: govByType,
      byStatus: govByStatus
    },
    privateJobs: {
      total: jobTotal,
      activePublished: jobActivePublished,
      expired: jobExpired,
      pendingVerification: jobPendingVerification,
      byStatus: jobByStatus
    },
    applications: {
      submittedInternal: submittedInternalApplications,
      externalApplyClicks,
      externalLinksOpened
    },
    portalMetrics: [
      {
        portal: 'GOV',
        label: 'Government Jobs & Info',
        totalListings: govTotal,
        activePublished: govActivePublished,
        pendingVerification: govByStatus.PENDING_VERIFICATION
      },
      {
        portal: 'PRIVATE',
        label: 'Global Private Jobs',
        totalListings: jobTotal,
        activePublished: jobActivePublished,
        pendingVerification: jobPendingVerification
      },
      {
        portal: 'FREELANCE',
        label: 'Freelancing Marketplace',
        totalListings: freelanceTotalProjects,
        activePublished: flProjectsByStatus.OPEN,
        pendingVerification: freelancePendingMod
      },
      {
        portal: 'BLOG',
        label: 'Career Blog CMS',
        totalListings: blogTotal,
        activePublished: blogByStatus.PUBLISHED,
        pendingVerification: blogByStatus.SCHEDULED
      }
    ],
    toolsAndBlog: {
      totalResumes: resumeTotalCount,
      blogPosts: blogByStatus
    },
    freelance: {
      profiles: flProfiles,
      projects: {
        total: freelanceTotalProjects,
        disputed: fp.disputed?.[0]?.count ?? 0,
        byModeration: flProjectsByMod,
        byStatus: flProjectsByStatus
      },
      proposals: flProposals,
      reviews: flReviews
    },
    recentRegistrations: recentUsers.map((usr) => ({
      id: usr._id.toString(),
      fullName: usr.fullName,
      email: usr.email,
      roleCode: usr.roleCode,
      status: usr.status,
      countryCode: usr.countryCode ?? null,
      isEmailVerified: Boolean(usr.isEmailVerified),
      createdAt: usr.createdAt
    })),
    recentAuditActivities: recentAudits.map((log) => ({
      id: log._id.toString(),
      actorRole: log.actorRole,
      action: log.action,
      resourceType: log.resourceType,
      resourceId: log.resourceId ?? null,
      status: log.status,
      createdAt: log.createdAt
    }))
  };
}

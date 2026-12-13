/**
 * @fileoverview Service for Verified Employer Ratings & Reviews (Phase 8.2, OD-55).
 * Enforces INTERNAL JobApplication eligibility, plain-text sanitization, and scoped moderation.
 */

import sanitizeHtml from 'sanitize-html';
import { Employer } from '../../models/employer.model.js';
import { EmployerReview } from '../../models/employerReview.model.js';
import { Job } from '../../models/job.model.js';
import { JobApplication } from '../../models/jobApplication.model.js';
import { AppError } from '../../utils/appError.js';
import { createAuditLog } from '../audit/audit.service.js';
import { maybeCreateOwnerNotificationFromAudit } from '../owner/ownerNotifications.service.js';
import { ROLES } from '../rbac/rbac.constants.js';

function sanitizePlainReviewText(rawText) {
  return sanitizeHtml(String(rawText || ''), { allowedTags: [], allowedAttributes: {} })
    .replace(/\s+/g, ' ')
    .trim();
}

async function recalculateEmployerAggregate(employerId) {
  const agg = await EmployerReview.aggregate([
    {
      $match: {
        employerId,
        isDeleted: false,
        moderationStatus: 'PUBLISHED'
      }
    },
    {
      $group: {
        _id: null,
        count: { $sum: 1 },
        avg: { $avg: '$rating' }
      }
    }
  ]);

  const row = agg[0];
  await Employer.updateOne(
    { _id: employerId },
    {
      $set: {
        ratingCount: row ? row.count : 0,
        ratingAverage: row ? Number(row.avg.toFixed(2)) : 0
      }
    }
  );
}

/**
 * Lists published public reviews for an Employer.
 *
 * @param {string} employerId
 */
export async function listPublicEmployerReviews(employerId) {
  const employer = await Employer.findOne({ _id: employerId, isDeleted: false })
    .select('companyName ratingAverage ratingCount')
    .lean();
  if (!employer) {
    throw new AppError('Employer not found', 404, 'EMPLOYER_NOT_FOUND');
  }

  const items = await EmployerReview.find({
    employerId,
    isDeleted: false,
    moderationStatus: 'PUBLISHED'
  })
    .populate('reviewerId', 'fullName')
    .populate('jobId', 'title slug')
    .select('rating comment createdAt reviewerId jobId')
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();

  return {
    employer: {
      id: employer._id.toString(),
      companyName: employer.companyName,
      ratingAverage: employer.ratingAverage || 0,
      ratingCount: employer.ratingCount || 0
    },
    items: items.map((r) => ({
      id: r._id.toString(),
      rating: r.rating,
      comment: r.comment,
      reviewerName: r.reviewerId?.fullName || 'Verified Candidate',
      jobTitle: r.jobId?.title || null,
      createdAt: r.createdAt
    }))
  };
}

/**
 * Submits a verified Employer review for a job (`OD-55`: INTERNAL JobApplication required).
 *
 * @param {string} jobSlug
 * @param {{ id: string, roleCode: string }} actor
 * @param {{ rating: number, comment: string }} input
 */
export async function createEmployerReviewForJob(jobSlug, actor, input) {
  if (actor.roleCode !== ROLES.CANDIDATE) {
    throw new AppError('Only candidates can review employers', 403, 'FORBIDDEN');
  }

  const job = await Job.findOne({ slug: jobSlug, isDeleted: false }).lean();
  if (!job) {
    throw new AppError('Job not found', 404, 'JOB_NOT_FOUND');
  }

  const application = await JobApplication.findOne({
    userId: actor.id,
    jobId: job._id,
    applyMode: 'INTERNAL',
    isDeleted: false
  }).lean();

  if (!application) {
    throw new AppError(
      'Only verified internal applicants for this job can submit an employer review',
      403,
      'REVIEW_NOT_ELIGIBLE'
    );
  }

  const cleanComment = sanitizePlainReviewText(input.comment);
  if (cleanComment.length < 20) {
    throw new AppError('Review must contain at least 20 plain-text characters', 400, 'VALIDATION_ERROR');
  }

  try {
    const created = await EmployerReview.create({
      employerId: job.employerId,
      jobId: job._id,
      reviewerId: actor.id,
      applicationId: application._id,
      countryCode: job.countryCode,
      rating: input.rating,
      comment: cleanComment,
      moderationStatus: 'PUBLISHED'
    });

    await recalculateEmployerAggregate(job.employerId);
    return created.toObject();
  } catch (err) {
    if (err && err.code === 11000) {
      throw new AppError('You have already reviewed this employer for this job', 409, 'DUPLICATE_REVIEW');
    }
    throw err;
  }
}

/**
 * Reports an Employer review once per authenticated user.
 */
export async function reportEmployerReview(reviewId, actorId, reason) {
  const review = await EmployerReview.findOne({ _id: reviewId, isDeleted: false });
  if (!review) {
    throw new AppError('Review not found', 404, 'REVIEW_NOT_FOUND');
  }
  if (review.reportedBy.some((id) => id.toString() === actorId)) {
    throw new AppError('You have already reported this review', 409, 'ALREADY_REPORTED');
  }

  const cleanReason = sanitizePlainReviewText(reason);
  review.reportedBy.push(actorId);
  review.reportCount += 1;
  review.reports.push({ userId: actorId, reason: cleanReason, createdAt: new Date() });
  await review.save();
  return { reportCount: review.reportCount };
}

/**
 * Lists Employer reviews for Owner or country-scoped Admin moderation.
 */
export async function listAdminEmployerReviews(actor) {
  const filter = { isDeleted: false };
  if (actor.roleCode === ROLES.ADMIN) {
    const countries = actor.delegatedScope?.countries || [];
    if (countries.length > 0) {
      filter.countryCode = { $in: countries };
    }
  }
  const items = await EmployerReview.find(filter)
    .populate('employerId', 'companyName')
    .populate('jobId', 'title slug')
    .sort({ reportCount: -1, createdAt: -1 })
    .limit(50)
    .lean();
  return items;
}

/**
 * Moderates (`HIDE` / `RESTORE`) an Employer review (`OWNER` or country-scoped `ADMIN`).
 */
export async function moderateEmployerReview(reviewId, input, actor, context = {}) {
  const review = await EmployerReview.findOne({ _id: reviewId, isDeleted: false });
  if (!review) {
    throw new AppError('Review not found', 404, 'REVIEW_NOT_FOUND');
  }

  if (actor.roleCode === ROLES.ADMIN) {
    const countries = actor.delegatedScope?.countries || [];
    if (!countries.includes(review.countryCode)) {
      throw new AppError('Review is outside your delegated country scope', 403, 'FORBIDDEN');
    }
  }

  const beforeStatus = review.moderationStatus;
  review.moderationStatus = input.action === 'HIDE' ? 'HIDDEN' : 'PUBLISHED';
  review.moderatedBy = actor.id;
  review.moderatedAt = new Date();
  review.moderationReason = sanitizePlainReviewText(input.reason);
  await review.save();

  await recalculateEmployerAggregate(review.employerId);

  const audit = await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: `EMPLOYER_REVIEW_${input.action}`,
    resourceType: 'EmployerReview',
    resourceId: review._id.toString(),
    beforeSnapshot: { moderationStatus: beforeStatus },
    afterSnapshot: { moderationStatus: review.moderationStatus },
    metadata: { countryCode: review.countryCode, reason: review.moderationReason },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });
  await maybeCreateOwnerNotificationFromAudit(audit);

  return review.toObject();
}

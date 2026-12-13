/**
 * @fileoverview Service layer for Phase 4.5 Double-Blind Ratings & Reviews (OD-17, OD-36, OD-37).
 * Enforces COMPLETED-only eligibility, 7-day reveal window, pre-reveal editing, immutable published reviews,
 * anonymous/public display options, reviewee replies, flagging, moderation, and atomic rating aggregation.
 */

import mongoose from 'mongoose';
import { AuditLog } from '../../models/auditLog.model.js';
import { ClientProfile } from '../../models/clientProfile.model.js';
import { FreelanceProject } from '../../models/freelanceProject.model.js';
import { FreelancerProfile } from '../../models/freelancerProfile.model.js';
import { FreelanceReview } from '../../models/freelanceReview.model.js';
import { AppError } from '../../utils/appError.js';
import { stripHtmlToText } from '../../utils/htmlSanitizer.js';
import { createAuditLog } from '../audit/audit.service.js';
import { createUserNotification } from '../notifications/notifications.service.js';
import { ROLES } from '../rbac/rbac.constants.js';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function assertCountryScope(actor, countryCode) {
  if (actor.roleCode === ROLES.OWNER) return;
  const scoped = actor.delegatedScope?.countries || [];
  if (scoped.length > 0 && !scoped.includes(countryCode)) {
    throw new AppError('You do not have permission for this country scope', 403, 'COUNTRY_SCOPE_DENIED');
  }
}

function sanitizePlainText(value, minLen, fieldLabel) {
  const cleaned = stripHtmlToText(value || '').replace(/\s+/g, ' ').trim();
  if (cleaned.length < minLen) {
    throw new AppError(`${fieldLabel} must contain at least ${minLen} plain-text characters`, 400, 'VALIDATION_ERROR');
  }
  return cleaned;
}

/**
 * Recomputes ratingAverage and ratingCount for a reviewee from eligible PUBLISHED visible reviews only.
 */
async function recomputeRevieweeAggregate(revieweeId, revieweeRole, session = null) {
  const agg = await FreelanceReview.aggregate(
    [
      {
        $match: {
          revieweeId: new mongoose.Types.ObjectId(revieweeId),
          revieweeRole,
          blindStatus: 'PUBLISHED',
          isDeleted: false
        }
      },
      {
        $group: {
          _id: null,
          avg: { $avg: '$rating' },
          count: { $sum: 1 }
        }
      }
    ],
    session ? { session } : {}
  );

  const ratingCount = agg[0]?.count || 0;
  const ratingAverage = ratingCount > 0 ? Math.round(agg[0].avg * 100) / 100 : 0;
  const Model = revieweeRole === 'FREELANCER' ? FreelancerProfile : ClientProfile;

  await Model.updateOne(
    { userId: revieweeId, isDeleted: false },
    { $set: { ratingAverage, ratingCount } },
    session ? { session } : {}
  );
}

/**
 * Lazily reveals any BLIND_PENDING reviews whose 7-day revealAt deadline has passed (OD-17).
 */
export async function revealDueReviews(filter = {}) {
  const now = new Date();
  const query = {
    blindStatus: 'BLIND_PENDING',
    revealAt: { $lte: now },
    isDeleted: false,
    ...filter
  };

  const due = await FreelanceReview.find(query).lean();
  if (due.length === 0) return 0;

  const session = await mongoose.startSession();
  let revealedCount = 0;
  try {
    await session.withTransaction(async () => {
      const res = await FreelanceReview.updateMany(
        { _id: { $in: due.map((d) => d._id) }, blindStatus: 'BLIND_PENDING', isDeleted: false },
        { $set: { blindStatus: 'PUBLISHED', publishedAt: now }, $inc: { __v: 1 } },
        { session }
      );
      revealedCount = res.modifiedCount || 0;

      const uniqueTargets = new Map();
      for (const r of due) {
        uniqueTargets.set(`${r.revieweeId.toString()}:${r.revieweeRole}`, {
          revieweeId: r.revieweeId,
          revieweeRole: r.revieweeRole
        });
      }
      for (const target of uniqueTargets.values()) {
        await recomputeRevieweeAggregate(target.revieweeId, target.revieweeRole, session);
      }
    });
  } finally {
    await session.endSession();
  }

  if (revealedCount > 0) {
    await Promise.allSettled(
      due.map((r) =>
        createUserNotification({
          userId: r.revieweeId.toString(),
          roleScope: r.revieweeRole,
          type: 'REVIEWS_REVEALED',
          title: 'Project Review Published',
          message: 'Your verified project review is now public after the 7-day double-blind window.',
          actionRoute: `/freelance/workspace/${r.projectId.toString()}`,
          resourceType: 'FreelanceReview',
          resourceId: r._id.toString(),
          idempotencyKey: `rev_pub_${r._id.toString()}`
        })
      )
    );
  }
  return revealedCount;
}

function toPublicReviewDto(review, reviewerUser) {
  const isAnon = review.displayMode === 'ANONYMOUS';
  return {
    id: review._id.toString(),
    projectId: review.projectId.toString(),
    reviewerRole: review.reviewerRole,
    revieweeRole: review.revieweeRole,
    reviewerName: isAnon
      ? review.reviewerRole === 'CLIENT'
        ? 'Verified Client'
        : 'Verified Freelancer'
      : reviewerUser?.fullName || (review.reviewerRole === 'CLIENT' ? 'Client' : 'Freelancer'),
    isAnonymous: isAnon,
    isVerified: true,
    rating: review.rating,
    subRatings: review.subRatings || {},
    comment: review.comment,
    replyText: review.replyText ?? null,
    repliedAt: review.repliedAt ?? null,
    blindStatus: review.blindStatus,
    publishedAt: review.publishedAt ?? null,
    flaggedAt: review.flaggedAt ?? null,
    createdAt: review.createdAt
  };
}

/**
 * Returns review state inside /freelance/workspace/:projectId (strictly concealing counterparty BLIND_PENDING content).
 */
export async function getWorkspaceReviews(projectId, actor) {
  const project = await FreelanceProject.findOne({ _id: projectId, isDeleted: false }).lean();
  if (!project) throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');

  const isClient = project.clientId?.toString() === actor.id;
  const isFreelancer = project.acceptedFreelancerId?.toString() === actor.id;
  if (!isClient && !isFreelancer) {
    throw new AppError('Only matched project participants can access project reviews', 403, 'WORKSPACE_FORBIDDEN');
  }

  await revealDueReviews({ projectId: project._id });

  const reviews = await FreelanceReview.find({ projectId: project._id, isDeleted: false })
    .populate('reviewerId', 'fullName')
    .lean();

  const mine = reviews.find((r) => r.reviewerId?._id?.toString() === actor.id || r.reviewerId?.toString() === actor.id) || null;
  const other = reviews.find((r) => (r.reviewerId?._id?.toString() || r.reviewerId?.toString()) !== actor.id) || null;

  return {
    projectId: project._id.toString(),
    projectStatus: project.projectStatus,
    completedAt: project.completedAt ?? null,
    revealAt: project.completedAt ? new Date(new Date(project.completedAt).getTime() + SEVEN_DAYS_MS) : null,
    canSubmit: project.projectStatus === 'COMPLETED' && !mine,
    canEdit: Boolean(mine && mine.blindStatus === 'BLIND_PENDING'),
    myReview: mine
      ? {
          id: mine._id.toString(),
          rating: mine.rating,
          subRatings: mine.subRatings || {},
          comment: mine.comment,
          displayMode: mine.displayMode,
          blindStatus: mine.blindStatus,
          revealAt: mine.revealAt,
          publishedAt: mine.publishedAt ?? null,
          replyText: mine.replyText ?? null,
          repliedAt: mine.repliedAt ?? null,
          editCount: mine.editCount || 0,
          __v: mine.__v
        }
      : null,
    counterpartyReview: other
      ? other.blindStatus === 'PUBLISHED'
        ? toPublicReviewDto(other, other.reviewerId)
        : other.blindStatus === 'HIDDEN'
          ? { id: other._id.toString(), blindStatus: 'HIDDEN', hiddenByModeration: true }
          : { submitted: true, blindStatus: 'BLIND_PENDING', revealAt: other.revealAt }
      : null
  };
}

/**
 * OD-17 + OD-37: Submits a review on a COMPLETED project. Publishes both atomically if counterparty already submitted.
 */
export async function submitProjectReview(projectId, actor, input, context = {}) {
  const project = await FreelanceProject.findOne({ _id: projectId, isDeleted: false }).lean();
  if (!project) throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');

  if (project.projectStatus !== 'COMPLETED') {
    throw new AppError('Reviews are only allowed on COMPLETED projects (OD-17)', 409, 'PROJECT_NOT_COMPLETED');
  }

  const isClient = project.clientId?.toString() === actor.id;
  const isFreelancer = project.acceptedFreelancerId?.toString() === actor.id;
  if (!isClient && !isFreelancer) {
    throw new AppError('Only matched project participants can submit a review', 403, 'WORKSPACE_FORBIDDEN');
  }

  const reviewerRole = isClient ? 'CLIENT' : 'FREELANCER';
  const revieweeRole = isClient ? 'FREELANCER' : 'CLIENT';
  const revieweeId = isClient ? project.acceptedFreelancerId : project.clientId;
  const cleanComment = sanitizePlainText(input.comment, 20, 'Review comment').slice(0, 1500);
  const completedAt = project.completedAt ? new Date(project.completedAt) : new Date();
  const revealAt = new Date(completedAt.getTime() + SEVEN_DAYS_MS);
  const now = new Date();

  const session = await mongoose.startSession();
  let createdReview;
  let bothRevealed = false;

  try {
    await session.withTransaction(async () => {
      const existingMine = await FreelanceReview.findOne({
        projectId: project._id,
        reviewerId: actor.id,
        isDeleted: false
      }).session(session);

      if (existingMine) {
        throw new AppError('You have already submitted a review for this project', 409, 'DUPLICATE_REVIEW');
      }

      const counterparty = await FreelanceReview.findOne({
        projectId: project._id,
        reviewerId: revieweeId,
        isDeleted: false
      }).session(session);

      const shouldPublishNow = Boolean(counterparty) || revealAt.getTime() <= now.getTime();
      bothRevealed = shouldPublishNow;

      const [doc] = await FreelanceReview.create(
        [
          {
            projectId: project._id,
            reviewerId: actor.id,
            revieweeId,
            reviewerRole,
            revieweeRole,
            countryCode: project.countryCode,
            rating: input.rating,
            subRatings: input.subRatings || {},
            comment: cleanComment,
            displayMode: input.displayMode || 'PUBLIC',
            blindStatus: shouldPublishNow ? 'PUBLISHED' : 'BLIND_PENDING',
            revealAt,
            publishedAt: shouldPublishNow ? now : null
          }
        ],
        { session }
      );
      createdReview = doc;

      if (counterparty && counterparty.blindStatus === 'BLIND_PENDING') {
        counterparty.blindStatus = 'PUBLISHED';
        counterparty.publishedAt = now;
        await counterparty.save({ session });
      }

      if (shouldPublishNow) {
        await recomputeRevieweeAggregate(revieweeId, revieweeRole, session);
        if (counterparty) {
          await recomputeRevieweeAggregate(actor.id, reviewerRole, session);
        }
      }

      await AuditLog.create(
        [
          {
            actorId: actor.id,
            actorRole: actor.roleCode,
            action: 'FREELANCE_REVIEW_SUBMITTED',
            resourceType: 'FreelanceReview',
            resourceId: doc._id.toString(),
            afterSnapshot: {
              projectId: project._id.toString(),
              rating: input.rating,
              blindStatus: doc.blindStatus,
              displayMode: doc.displayMode
            },
            metadata: { portal: 'FREELANCE', countryCode: project.countryCode },
            ipAddress: context.ipAddress ?? null,
            userAgent: context.userAgent ?? null
          }
        ],
        { session }
      );
    });
  } catch (err) {
    if (err?.code === 11000) {
      throw new AppError('You have already submitted a review for this project', 409, 'DUPLICATE_REVIEW');
    }
    throw err;
  } finally {
    await session.endSession();
  }

  if (bothRevealed) {
    await Promise.allSettled([
      createUserNotification({
        userId: revieweeId.toString(),
        roleScope: revieweeRole,
        type: 'REVIEWS_REVEALED',
        title: 'Project Reviews Published',
        message: `Reviews for "${project.title}" are now visible.`,
        actionRoute: `/freelance/workspace/${project._id.toString()}`,
        resourceType: 'FreelanceReview',
        resourceId: createdReview._id.toString(),
        actorId: actor.id,
        idempotencyKey: `rev_both_${project._id.toString()}_${revieweeId.toString()}`
      }),
      createUserNotification({
        userId: actor.id,
        roleScope: reviewerRole,
        type: 'REVIEWS_REVEALED',
        title: 'Project Reviews Published',
        message: `Both reviews for "${project.title}" are now public.`,
        actionRoute: `/freelance/workspace/${project._id.toString()}`,
        resourceType: 'FreelanceReview',
        resourceId: createdReview._id.toString(),
        actorId: actor.id,
        idempotencyKey: `rev_both_${project._id.toString()}_${actor.id}`
      })
    ]);
  } else {
    await createUserNotification({
      userId: revieweeId.toString(),
      roleScope: revieweeRole,
      type: 'REVIEW_SUBMITTED_BLIND',
      title: 'Counterparty Submitted a Blind Review',
      message: `A review was submitted for "${project.title}". Submit yours to reveal both immediately, or wait 7 days.`,
      actionRoute: `/freelance/workspace/${project._id.toString()}`,
      resourceType: 'FreelanceReview',
      resourceId: createdReview._id.toString(),
      actorId: actor.id,
      idempotencyKey: `rev_blind_${project._id.toString()}_${revieweeId.toString()}`
    }).catch(() => {});
  }

  return getWorkspaceReviews(projectId, actor);
}

/**
 * OD-17: Reviewers may edit while BLIND_PENDING; published reviews are immutable.
 */
export async function editPendingReview(projectId, reviewId, actor, input, context = {}) {
  await revealDueReviews({ projectId: new mongoose.Types.ObjectId(projectId) });
  const review = await FreelanceReview.findOne({ _id: reviewId, projectId, isDeleted: false });
  if (!review) throw new AppError('Review not found', 404, 'REVIEW_NOT_FOUND');

  if (review.reviewerId.toString() !== actor.id) {
    throw new AppError('You can only edit your own review', 403, 'REVIEW_FORBIDDEN');
  }
  if (review.blindStatus !== 'BLIND_PENDING') {
    throw new AppError('Published or moderated reviews are immutable (OD-17)', 409, 'REVIEW_IMMUTABLE');
  }
  if (input.version !== undefined && review.__v !== input.version) {
    throw new AppError('Review was modified concurrently', 409, 'CONFLICT_VERSION');
  }

  if (input.rating !== undefined) review.rating = input.rating;
  if (input.subRatings !== undefined) review.subRatings = input.subRatings;
  if (input.comment !== undefined) {
    review.comment = sanitizePlainText(input.comment, 20, 'Review comment').slice(0, 1500);
  }
  if (input.displayMode !== undefined) review.displayMode = input.displayMode;
  review.editCount = (review.editCount || 0) + 1;
  await review.save();

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'FREELANCE_REVIEW_EDITED_PRE_PUBLISH',
    resourceType: 'FreelanceReview',
    resourceId: review._id.toString(),
    metadata: { portal: 'FREELANCE', editCount: review.editCount },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return getWorkspaceReviews(projectId, actor);
}

/**
 * OD-37: Reviewee can post one sanitized reply to a published written review.
 */
export async function replyToPublishedReview(reviewId, actor, input, context = {}) {
  const review = await FreelanceReview.findOne({ _id: reviewId, isDeleted: false });
  if (!review) throw new AppError('Review not found', 404, 'REVIEW_NOT_FOUND');

  if (review.revieweeId.toString() !== actor.id) {
    throw new AppError('Only the reviewed user can reply to this review', 403, 'REVIEW_FORBIDDEN');
  }
  if (review.blindStatus !== 'PUBLISHED') {
    throw new AppError('Replies are only allowed on published reviews', 409, 'REVIEW_NOT_PUBLISHED');
  }
  if (review.replyText) {
    throw new AppError('A reply has already been posted on this review', 409, 'ALREADY_REPLIED');
  }

  review.replyText = sanitizePlainText(input.replyText, 10, 'Reply').slice(0, 1000);
  review.repliedAt = new Date();
  await review.save();

  await createUserNotification({
    userId: review.reviewerId.toString(),
    roleScope: review.reviewerRole,
    type: 'REVIEW_REPLIED',
    title: 'Reply Posted to Your Review',
    message: 'Your counterparty posted a reply to your published review.',
    actionRoute: `/freelance/workspace/${review.projectId.toString()}`,
    resourceType: 'FreelanceReview',
    resourceId: review._id.toString(),
    actorId: actor.id,
    idempotencyKey: `rev_reply_${review._id.toString()}`
  }).catch(() => {});

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'FREELANCE_REVIEW_REPLIED',
    resourceType: 'FreelanceReview',
    resourceId: review._id.toString(),
    metadata: { portal: 'FREELANCE' },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return review.toObject();
}

/**
 * OD-36: Matched participant reports/flags a published review once with reason >= 10 chars.
 */
export async function flagPublishedReview(reviewId, actor, input, context = {}) {
  const review = await FreelanceReview.findOne({ _id: reviewId, isDeleted: false });
  if (!review) throw new AppError('Review not found', 404, 'REVIEW_NOT_FOUND');

  if (review.revieweeId.toString() !== actor.id && review.reviewerId.toString() !== actor.id) {
    throw new AppError('Only matched project participants can report a review', 403, 'REVIEW_FORBIDDEN');
  }
  if (review.reviewerId.toString() === actor.id) {
    throw new AppError('You cannot report your own review', 400, 'SELF_FLAG_NOT_ALLOWED');
  }
  if (review.blindStatus !== 'PUBLISHED') {
    throw new AppError('Only published reviews can be reported', 409, 'REVIEW_NOT_PUBLISHED');
  }
  if (review.flaggedAt) {
    throw new AppError('This review has already been reported', 409, 'ALREADY_FLAGGED');
  }

  review.flaggedBy = actor.id;
  review.flagReason = sanitizePlainText(input.reason, 10, 'Report reason').slice(0, 500);
  review.flaggedAt = new Date();
  await review.save();

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'FREELANCE_REVIEW_FLAGGED',
    resourceType: 'FreelanceReview',
    resourceId: review._id.toString(),
    metadata: { portal: 'FREELANCE', countryCode: review.countryCode },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return { flagged: true, reviewId: review._id.toString() };
}

/**
 * Public Freelancer Reviews (respects OD-18 privacy & OD-37 anonymous mode).
 */
export async function listPublicFreelancerReviews(username, query = {}) {
  const profile = await FreelancerProfile.findOne({
    username: String(username).toLowerCase(),
    moderationStatus: 'APPROVED',
    isPublic: true,
    isDeleted: false
  }).lean();

  if (!profile) {
    throw new AppError('Freelancer profile not found', 404, 'FREELANCER_NOT_FOUND');
  }

  await revealDueReviews({ revieweeId: profile.userId, revieweeRole: 'FREELANCER' });
  const freshProfile = await FreelancerProfile.findById(profile._id)
    .select('ratingAverage ratingCount')
    .lean();

  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(query.limit) || 10));
  const filter = {
    revieweeId: profile.userId,
    revieweeRole: 'FREELANCER',
    blindStatus: 'PUBLISHED',
    isDeleted: false
  };

  const [items, total] = await Promise.all([
    FreelanceReview.find(filter)
      .sort({ publishedAt: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('reviewerId', 'fullName')
      .lean(),
    FreelanceReview.countDocuments(filter)
  ]);

  return {
    ratingAverage: freshProfile?.ratingAverage ?? profile.ratingAverage ?? 0,
    ratingCount: freshProfile?.ratingCount ?? profile.ratingCount ?? 0,
    items: items.map((r) => toPublicReviewDto(r, r.reviewerId)),
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
  };
}

/**
 * Admin/Owner Review Moderation Queue.
 */
export async function listAdminReviews(actor, query = {}) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(query.limit) || 20));
  const filter = { isDeleted: false };

  if (query.blindStatus) filter.blindStatus = query.blindStatus;
  if (query.flaggedOnly) filter.flaggedAt = { $ne: null };

  const scopedCountries = actor.roleCode === ROLES.OWNER ? [] : actor.delegatedScope?.countries || [];
  if (query.countryCode) {
    assertCountryScope(actor, query.countryCode);
    filter.countryCode = query.countryCode;
  } else if (scopedCountries.length > 0) {
    filter.countryCode = { $in: scopedCountries };
  }

  const [items, total] = await Promise.all([
    FreelanceReview.find(filter)
      .sort({ flaggedAt: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('reviewerId', 'fullName')
      .populate('revieweeId', 'fullName')
      .populate('projectId', 'title slug')
      .lean(),
    FreelanceReview.countDocuments(filter)
  ]);

  return {
    items: items.map((r) => ({
      id: r._id.toString(),
      projectTitle: r.projectId?.title || 'Project',
      projectSlug: r.projectId?.slug || null,
      reviewerName: r.reviewerId?.fullName || 'User',
      revieweeName: r.revieweeId?.fullName || 'User',
      reviewerRole: r.reviewerRole,
      revieweeRole: r.revieweeRole,
      countryCode: r.countryCode,
      rating: r.rating,
      comment: r.comment,
      displayMode: r.displayMode,
      blindStatus: r.blindStatus,
      flaggedAt: r.flaggedAt ?? null,
      flagReason: r.flagReason ?? null,
      moderationReason: r.moderationReason ?? null,
      publishedAt: r.publishedAt ?? null,
      createdAt: r.createdAt
    })),
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
  };
}

/**
 * OD-36: Admin/Owner HIDE or RESTORE review with mandatory reason, updating aggregates atomically.
 */
export async function moderateReview(reviewId, actor, input, context = {}) {
  const existing = await FreelanceReview.findOne({ _id: reviewId, isDeleted: false });
  if (!existing) throw new AppError('Review not found', 404, 'REVIEW_NOT_FOUND');
  assertCountryScope(actor, existing.countryCode);

  if (existing.blindStatus === 'BLIND_PENDING') {
    throw new AppError('Cannot HIDE/RESTORE a review that is still BLIND_PENDING', 409, 'REVIEW_NOT_PUBLISHED');
  }

  const nextStatus = input.action === 'HIDE' ? 'HIDDEN' : 'PUBLISHED';
  if (existing.blindStatus === nextStatus) {
    throw new AppError(`Review is already ${nextStatus}`, 409, 'INVALID_TRANSITION');
  }

  const cleanReason = sanitizePlainText(input.reason, 10, 'Moderation reason').slice(0, 500);
  const now = new Date();
  const session = await mongoose.startSession();
  const prevStatus = existing.blindStatus;

  try {
    await session.withTransaction(async () => {
      existing.blindStatus = nextStatus;
      existing.moderationReason = cleanReason;
      existing.moderatedBy = actor.id;
      existing.moderatedAt = now;
      if (nextStatus === 'PUBLISHED' && !existing.publishedAt) {
        existing.publishedAt = now;
      }
      await existing.save({ session });
      await recomputeRevieweeAggregate(existing.revieweeId, existing.revieweeRole, session);
    });
  } finally {
    await session.endSession();
  }

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'FREELANCE_REVIEW_MODERATED',
    resourceType: 'FreelanceReview',
    resourceId: existing._id.toString(),
    beforeSnapshot: { blindStatus: prevStatus },
    afterSnapshot: { blindStatus: nextStatus, reason: cleanReason },
    metadata: { portal: 'FREELANCE', countryCode: existing.countryCode, action: input.action },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  await createUserNotification({
    userId: existing.reviewerId.toString(),
    roleScope: existing.reviewerRole,
    type: 'REVIEW_MODERATED',
    title: nextStatus === 'HIDDEN' ? 'Review Hidden by Moderation' : 'Review Restored',
    message: `A moderator ${nextStatus === 'HIDDEN' ? 'hid' : 'restored'} your project review: ${cleanReason}`,
    actionRoute: `/freelance/workspace/${existing.projectId.toString()}`,
    resourceType: 'FreelanceReview',
    resourceId: existing._id.toString(),
    actorId: actor.id,
    idempotencyKey: `rev_mod_${existing._id.toString()}_${now.getTime()}`
  }).catch(() => {});

  return { id: existing._id.toString(), blindStatus: existing.blindStatus, moderationReason: existing.moderationReason };
}

/**
 * Soft-deletes a review and recomputes aggregates atomically.
 */
export async function deleteReview(reviewId, actor, context = {}) {
  const existing = await FreelanceReview.findOne({ _id: reviewId, isDeleted: false });
  if (!existing) throw new AppError('Review not found', 404, 'REVIEW_NOT_FOUND');
  assertCountryScope(actor, existing.countryCode);

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      existing.isDeleted = true;
      existing.deletedAt = new Date();
      await existing.save({ session });
      await recomputeRevieweeAggregate(existing.revieweeId, existing.revieweeRole, session);
    });
  } finally {
    await session.endSession();
  }

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'FREELANCE_REVIEW_DELETED',
    resourceType: 'FreelanceReview',
    resourceId: existing._id.toString(),
    metadata: { portal: 'FREELANCE', countryCode: existing.countryCode },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return { deleted: true, id: existing._id.toString() };
}

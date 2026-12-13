/**
 * @fileoverview Express HTTP handlers for Phase 4.5 Double-Blind Ratings & Reviews.
 */

import {
  deleteReview,
  editPendingReview,
  flagPublishedReview,
  getWorkspaceReviews,
  listAdminReviews,
  listPublicFreelancerReviews,
  moderateReview,
  replyToPublishedReview,
  submitProjectReview
} from './freelanceReview.service.js';

function reqMeta(req) {
  return {
    ipAddress: req.ip || null,
    userAgent: req.get('user-agent') || null
  };
}

export async function getWorkspaceReviewsHandler(req, res, next) {
  try {
    const data = await getWorkspaceReviews(req.params.projectId, req.user);
    return res.json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

export async function submitProjectReviewHandler(req, res, next) {
  try {
    const data = await submitProjectReview(req.params.projectId, req.user, req.body, reqMeta(req));
    return res.status(201).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

export async function editPendingReviewHandler(req, res, next) {
  try {
    const data = await editPendingReview(req.params.projectId, req.params.reviewId, req.user, req.body, reqMeta(req));
    return res.json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

export async function replyToPublishedReviewHandler(req, res, next) {
  try {
    const data = await replyToPublishedReview(req.params.reviewId, req.user, req.body, reqMeta(req));
    return res.json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

export async function flagPublishedReviewHandler(req, res, next) {
  try {
    const data = await flagPublishedReview(req.params.reviewId, req.user, req.body, reqMeta(req));
    return res.json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

export async function listPublicFreelancerReviewsHandler(req, res, next) {
  try {
    const result = await listPublicFreelancerReviews(req.params.username, req.query);
    return res.json({
      success: true,
      data: {
        ratingAverage: result.ratingAverage,
        ratingCount: result.ratingCount,
        items: result.items
      },
      meta: result.meta
    });
  } catch (err) {
    return next(err);
  }
}

export async function listAdminReviewsHandler(req, res, next) {
  try {
    const result = await listAdminReviews(req.user, req.query);
    return res.json({ success: true, data: { items: result.items }, meta: result.meta });
  } catch (err) {
    return next(err);
  }
}

export async function moderateReviewHandler(req, res, next) {
  try {
    const data = await moderateReview(req.params.reviewId, req.user, req.body, reqMeta(req));
    return res.json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

export async function deleteReviewHandler(req, res, next) {
  try {
    const data = await deleteReview(req.params.reviewId, req.user, reqMeta(req));
    return res.json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

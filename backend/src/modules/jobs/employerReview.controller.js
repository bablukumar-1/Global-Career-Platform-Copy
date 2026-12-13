/**
 * @fileoverview Express controllers for Verified Employer Ratings & Reviews (Phase 8.2).
 */

import {
  createEmployerReviewForJob,
  listAdminEmployerReviews,
  listPublicEmployerReviews,
  moderateEmployerReview,
  reportEmployerReview
} from './employerReview.service.js';

export async function listPublicEmployerReviewsHandler(req, res, next) {
  try {
    const data = await listPublicEmployerReviews(req.params.employerId);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function createEmployerReviewForJobHandler(req, res, next) {
  try {
    const review = await createEmployerReviewForJob(req.params.slug, req.user, req.body);
    res.status(201).json({ success: true, data: { review } });
  } catch (err) {
    next(err);
  }
}

export async function reportEmployerReviewHandler(req, res, next) {
  try {
    const data = await reportEmployerReview(req.params.reviewId, req.user.id, req.body.reason);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function listAdminEmployerReviewsHandler(req, res, next) {
  try {
    const items = await listAdminEmployerReviews(req.user);
    res.status(200).json({ success: true, data: { items } });
  } catch (err) {
    next(err);
  }
}

export async function moderateEmployerReviewHandler(req, res, next) {
  try {
    const review = await moderateEmployerReview(req.params.reviewId, req.body, req.user, {
      ipAddress: req.ip || null,
      userAgent: req.get('user-agent') || null
    });
    res.status(200).json({ success: true, data: { review } });
  } catch (err) {
    next(err);
  }
}

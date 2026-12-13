/**
 * @fileoverview Mongoose model for Double-Blind Freelance Project Reviews (Phase 4.5 — OD-17, OD-36, OD-37).
 */

import mongoose from 'mongoose';

export const REVIEW_BLIND_STATUSES = Object.freeze(['BLIND_PENDING', 'PUBLISHED', 'HIDDEN']);
export const REVIEW_DISPLAY_MODES = Object.freeze(['PUBLIC', 'ANONYMOUS']);
export const REVIEW_ROLES = Object.freeze(['CLIENT', 'FREELANCER']);

const subRatingsSchema = new mongoose.Schema(
  {
    communication: { type: Number, min: 1, max: 5, default: null },
    quality: { type: Number, min: 1, max: 5, default: null },
    timeliness: { type: Number, min: 1, max: 5, default: null }
  },
  { _id: false }
);

const freelanceReviewSchema = new mongoose.Schema(
  {
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FreelanceProject',
      required: true
    },
    reviewerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    revieweeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    reviewerRole: {
      type: String,
      enum: REVIEW_ROLES,
      required: true
    },
    revieweeRole: {
      type: String,
      enum: REVIEW_ROLES,
      required: true
    },
    countryCode: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      match: /^[A-Z]{2}$/
    },
    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5
    },
    subRatings: {
      type: subRatingsSchema,
      default: () => ({})
    },
    comment: {
      type: String,
      required: true,
      trim: true,
      minlength: 20,
      maxlength: 1500
    },
    displayMode: {
      type: String,
      enum: REVIEW_DISPLAY_MODES,
      default: 'PUBLIC'
    },
    replyText: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: null
    },
    repliedAt: {
      type: Date,
      default: null
    },
    blindStatus: {
      type: String,
      enum: REVIEW_BLIND_STATUSES,
      default: 'BLIND_PENDING'
    },
    revealAt: {
      type: Date,
      required: true
    },
    publishedAt: {
      type: Date,
      default: null
    },
    editCount: {
      type: Number,
      min: 0,
      default: 0
    },
    flaggedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    flagReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null
    },
    flaggedAt: {
      type: Date,
      default: null
    },
    moderationReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null
    },
    moderatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    moderatedAt: {
      type: Date,
      default: null
    },
    isDeleted: {
      type: Boolean,
      default: false
    },
    deletedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true,
    versionKey: '__v',
    optimisticConcurrency: true,
    collection: 'freelance_reviews'
  }
);

freelanceReviewSchema.index(
  { projectId: 1, reviewerId: 1 },
  { unique: true, partialFilterExpression: { isDeleted: false } }
);
freelanceReviewSchema.index({
  revieweeId: 1,
  revieweeRole: 1,
  blindStatus: 1,
  isDeleted: 1,
  publishedAt: -1
});
freelanceReviewSchema.index({ blindStatus: 1, revealAt: 1, isDeleted: 1 });
freelanceReviewSchema.index({ countryCode: 1, blindStatus: 1, flaggedAt: -1, isDeleted: 1 });

export const FreelanceReview = mongoose.model('FreelanceReview', freelanceReviewSchema);

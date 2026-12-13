/**
 * @fileoverview Mongoose model for Verified Employer Ratings & Reviews (Phase 8.2, OD-55).
 * Restricted to verified INTERNAL JobApplication candidates; 1 review per (employerId, reviewerId, jobId).
 */

import mongoose from 'mongoose';

export const EMPLOYER_REVIEW_STATUSES = Object.freeze(['PUBLISHED', 'HIDDEN']);

const reportEntrySchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    reason: { type: String, required: true, trim: true, maxlength: 500 },
    createdAt: { type: Date, default: () => new Date() }
  },
  { _id: false }
);

const employerReviewSchema = new mongoose.Schema(
  {
    employerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employer',
      required: true
    },
    jobId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Job',
      required: true
    },
    reviewerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    applicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'JobApplication',
      required: true
    },
    countryCode: {
      type: String,
      uppercase: true,
      trim: true,
      default: 'IN'
    },
    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5
    },
    comment: {
      type: String,
      required: true,
      trim: true,
      minlength: 20,
      maxlength: 1500
    },
    moderationStatus: {
      type: String,
      enum: EMPLOYER_REVIEW_STATUSES,
      default: 'PUBLISHED'
    },
    reportCount: {
      type: Number,
      min: 0,
      default: 0
    },
    reportedBy: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
      default: []
    },
    reports: {
      type: [reportEntrySchema],
      default: []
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
    moderationReason: {
      type: String,
      trim: true,
      maxlength: 500,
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
    collection: 'employer_reviews'
  }
);

employerReviewSchema.index({ employerId: 1, reviewerId: 1, jobId: 1 }, { unique: true });
employerReviewSchema.index({ employerId: 1, moderationStatus: 1, isDeleted: 1, createdAt: -1 });
employerReviewSchema.index({ moderationStatus: 1, reportCount: -1, createdAt: -1 });

export const EmployerReview =
  mongoose.models.EmployerReview || mongoose.model('EmployerReview', employerReviewSchema);

/**
 * @fileoverview Mongoose model for user-facing In-App Notifications (`notifications` collection) — Phase 4.4 (OD-19, OD-34).
 * Kept strictly separate from Owner-only `OwnerNotification` (`owner_notifications`).
 */

import mongoose from 'mongoose';

export const NOTIFICATION_TYPES = Object.freeze([
  'PROPOSAL_RECEIVED',
  'PROPOSAL_SHORTLISTED',
  'PROPOSAL_REJECTED',
  'PROPOSAL_ACCEPTED',
  'PROJECT_PROGRESS_UPDATED',
  'COMPLETION_REQUESTED',
  'COMPLETION_CONFIRMED',
  'COMPLETION_REJECTED',
  'DEADLINE_EXTENDED',
  'CANCELLATION_REQUESTED',
  'PROJECT_CANCELLED',
  'DISPUTE_OPENED',
  'DISPUTE_RESOLVED',
  'REVIEW_ELIGIBLE',
  'REVIEW_SUBMITTED_BLIND',
  'REVIEWS_REVEALED',
  'REVIEW_REPLIED',
  'REVIEW_MODERATED',
  'JOB_ALERT_MATCH',
  'EMPLOYER_VERIFIED',
  'EMPLOYER_REJECTED',
  'EMPLOYER_INFO_REQUESTED'
]);

const NINETY_DAYS_MS = 90 * 24 * 60 * 60 * 1000;

const notificationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    roleScope: {
      type: String,
      trim: true,
      maxlength: 30,
      default: 'CLIENT'
    },
    type: {
      type: String,
      enum: NOTIFICATION_TYPES,
      required: true
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500
    },
    actionRoute: {
      type: String,
      trim: true,
      maxlength: 240,
      default: null
    },
    resourceType: {
      type: String,
      trim: true,
      maxlength: 60,
      default: null
    },
    resourceId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    isRead: {
      type: Boolean,
      default: false
    },
    readAt: {
      type: Date,
      default: null
    },
    idempotencyKey: {
      type: String,
      trim: true,
      maxlength: 180,
      default: undefined
    },
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + NINETY_DAYS_MS)
    },
    isDeleted: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: true,
    versionKey: '__v',
    collection: 'notifications'
  }
);

notificationSchema.index({ userId: 1, isDeleted: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ idempotencyKey: 1 }, { unique: true, sparse: true });
notificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const Notification = mongoose.model('Notification', notificationSchema);

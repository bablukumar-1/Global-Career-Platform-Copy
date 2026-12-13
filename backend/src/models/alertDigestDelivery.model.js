/**
 * @fileoverview Idempotent delivery log for Phase 8 scheduled job alert email digests (90-day TTL).
 * Prevents duplicate digests and repeat listing deliveries across retries.
 */

import mongoose from 'mongoose';

const sentListingRefSchema = new mongoose.Schema(
  {
    targetType: {
      type: String,
      enum: ['GOV_POST', 'JOB', 'FREELANCE_PROJECT'],
      required: true
    },
    targetId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true
    }
  },
  { _id: false }
);

const NINETY_DAYS_MS = 90 * 24 * 60 * 60 * 1000;

const alertDigestDeliverySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    digestRunKey: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      maxlength: 120
    },
    frequency: {
      type: String,
      enum: ['DAILY', 'WEEKLY'],
      required: true
    },
    status: {
      type: String,
      enum: ['SENDING', 'SENT', 'FAILED'],
      default: 'SENDING'
    },
    retryCount: {
      type: Number,
      min: 0,
      default: 0
    },
    sentListings: {
      type: [sentListingRefSchema],
      default: []
    },
    sentAt: {
      type: Date,
      default: null
    },
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + NINETY_DAYS_MS)
    }
  },
  {
    timestamps: true,
    versionKey: false,
    collection: 'alert_digest_deliveries'
  }
);

alertDigestDeliverySchema.index({ userId: 1, createdAt: -1 });
alertDigestDeliverySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const AlertDigestDelivery =
  mongoose.models.AlertDigestDelivery ||
  mongoose.model('AlertDigestDelivery', alertDigestDeliverySchema);

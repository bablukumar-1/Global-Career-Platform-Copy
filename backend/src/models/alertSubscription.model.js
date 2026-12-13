import mongoose from 'mongoose';
import { GOV_POST_TYPES } from './governmentPost.model.js';

const alertSubscriptionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    countries: {
      type: [
        {
          type: String,
          uppercase: true,
          trim: true,
          match: /^[A-Z]{2}$/
        }
      ],
      default: []
    },
    locationIds: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'Location'
        }
      ],
      default: []
    },
    postTypes: {
      type: [
        {
          type: String,
          enum: GOV_POST_TYPES,
          uppercase: true
        }
      ],
      default: []
    },
    portals: {
      type: [
        {
          type: String,
          enum: ['GOV', 'PRIVATE', 'FREELANCE'],
          uppercase: true
        }
      ],
      default: ['GOV', 'PRIVATE']
    },
    categoryIds: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'Category'
        }
      ],
      default: []
    },
    digestFrequency: {
      type: String,
      enum: ['OFF', 'DAILY', 'WEEKLY'],
      default: 'OFF'
    },
    emailDigestConsent: {
      type: Boolean,
      default: false
    },
    emailDigestConsentedAt: {
      type: Date,
      default: null
    },
    digestTimezone: {
      type: String,
      trim: true,
      maxlength: 60,
      default: 'UTC'
    },
    digestPreferredHour: {
      type: Number,
      min: 0,
      max: 23,
      default: 8
    },
    lastDigestedAt: {
      type: Date,
      default: null
    },
    qualifications: {
      type: [
        {
          type: String,
          trim: true,
          maxlength: 100
        }
      ],
      default: []
    },
    keywords: {
      type: String,
      trim: true,
      maxlength: 200,
      default: ''
    },
    isActive: {
      type: Boolean,
      default: true
    }
  },
  {
    timestamps: true,
    versionKey: '__v',
    optimisticConcurrency: true
  }
);

alertSubscriptionSchema.index({ userId: 1 }, { unique: true });
alertSubscriptionSchema.index({ isActive: 1, countries: 1 });
alertSubscriptionSchema.index({ isActive: 1, postTypes: 1 });
alertSubscriptionSchema.index({ isActive: 1, emailDigestConsent: 1, digestFrequency: 1 });

/**
 * Mongoose model for user job alert preferences (`alert_subscriptions` collection).
 */
export const AlertSubscription = mongoose.model('AlertSubscription', alertSubscriptionSchema);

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

/**
 * Mongoose model for user job alert preferences (`alert_subscriptions` collection).
 */
export const AlertSubscription = mongoose.model('AlertSubscription', alertSubscriptionSchema);

/**
 * @fileoverview Mongoose model for pre-aggregated daily analytics rollups (730-day TTL per OD-49).
 * Stores exact deduplicated visitor/session counts computed via `$addToSet` + `$size`.
 */

import mongoose from 'mongoose';
import { ANALYTICS_PORTAL_CODES } from './analyticsEvent.model.js';

const { Schema } = mongoose;

export const DAILY_ANALYTICS_TTL_MS = 730 * 24 * 60 * 60 * 1000;

const topSearchSchema = new Schema(
  {
    keyword: { type: String, required: true, trim: true, maxlength: 100 },
    count: { type: Number, required: true, min: 0 },
    zeroResultCount: { type: Number, required: true, min: 0, default: 0 }
  },
  { _id: false }
);

const topToolSchema = new Schema(
  {
    toolSlug: { type: String, required: true, trim: true, maxlength: 60 },
    count: { type: Number, required: true, min: 0 }
  },
  { _id: false }
);

const dailyAnalyticsSchema = new Schema(
  {
    dateKey: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/
    },
    date: {
      type: Date,
      required: true
    },
    portalCode: {
      type: String,
      required: true,
      enum: ANALYTICS_PORTAL_CODES
    },
    countryCode: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      maxlength: 10
    },
    pageViews: { type: Number, required: true, min: 0, default: 0 },
    listingViews: { type: Number, required: true, min: 0, default: 0 },
    uniqueVisitorsCount: { type: Number, required: true, min: 0, default: 0 },
    sessionsCount: { type: Number, required: true, min: 0, default: 0 },
    newVisitorsCount: { type: Number, required: true, min: 0, default: 0 },
    returningVisitorsCount: { type: Number, required: true, min: 0, default: 0 },
    authenticatedSessionsCount: { type: Number, required: true, min: 0, default: 0 },
    applyClicksCount: { type: Number, required: true, min: 0, default: 0 },
    alertClicksCount: { type: Number, required: true, min: 0, default: 0 },
    saveItemCount: { type: Number, required: true, min: 0, default: 0 },
    searchCount: { type: Number, required: true, min: 0, default: 0 },
    toolUseCount: { type: Number, required: true, min: 0, default: 0 },
    topSearches: { type: [topSearchSchema], default: [] },
    trafficSources: {
      direct: { type: Number, min: 0, default: 0 },
      organic_search: { type: Number, min: 0, default: 0 },
      social: { type: Number, min: 0, default: 0 },
      referral: { type: Number, min: 0, default: 0 },
      internal: { type: Number, min: 0, default: 0 }
    },
    topTools: { type: [topToolSchema], default: [] },
    rolledUpAt: {
      type: Date,
      required: true,
      default: () => new Date()
    },
    expiresAt: {
      type: Date,
      required: true,
      default: () => new Date(Date.now() + DAILY_ANALYTICS_TTL_MS)
    }
  },
  {
    collection: 'daily_analytics',
    versionKey: false
  }
);

dailyAnalyticsSchema.index({ dateKey: 1, portalCode: 1, countryCode: 1 }, { unique: true });
dailyAnalyticsSchema.index({ date: -1, portalCode: 1, countryCode: 1 });
dailyAnalyticsSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const DailyAnalytics =
  mongoose.models.DailyAnalytics || mongoose.model('DailyAnalytics', dailyAnalyticsSchema);

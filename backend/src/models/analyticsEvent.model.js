/**
 * @fileoverview Mongoose model for privacy-conscious first-party analytics events (90-day TTL).
 * Never stores raw IP addresses, raw User-Agent strings, emails, phone numbers, or user IDs.
 */

import mongoose from 'mongoose';

const { Schema } = mongoose;

export const ANALYTICS_EVENT_TYPES = Object.freeze([
  'PAGE_VIEW',
  'LISTING_VIEW',
  'APPLY_CLICK',
  'ALERT_CLICK',
  'SEARCH',
  'TOOL_USE',
  'RESUME_EXPORT',
  'SAVE_ITEM'
]);

export const ANALYTICS_PORTAL_CODES = Object.freeze([
  'GOV',
  'PRIVATE',
  'FREELANCE',
  'TOOLS',
  'BLOG',
  'GLOBAL'
]);

export const ANALYTICS_TRAFFIC_SOURCES = Object.freeze([
  'direct',
  'organic_search',
  'social',
  'referral',
  'internal'
]);

export const ANALYTICS_TARGET_TYPES = Object.freeze([
  'GOV_POST',
  'JOB',
  'FREELANCE_PROJECT',
  'FREELANCER_PROFILE',
  'BLOG_POST',
  'TOOL',
  'ALERT'
]);

const ANALYTICS_EVENT_TTL_MS = 90 * 24 * 60 * 60 * 1000;

const analyticsEventSchema = new Schema(
  {
    eventType: {
      type: String,
      required: true,
      enum: ANALYTICS_EVENT_TYPES
    },
    portalCode: {
      type: String,
      required: true,
      enum: ANALYTICS_PORTAL_CODES,
      default: 'GLOBAL'
    },
    countryCode: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      maxlength: 10,
      default: 'UNKNOWN'
    },
    visitorId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 64
    },
    sessionId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 64
    },
    isNewVisitor: {
      type: Boolean,
      required: true,
      default: false
    },
    isAuthenticated: {
      type: Boolean,
      required: true,
      default: false
    },
    routePath: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
      default: '/'
    },
    targetType: {
      type: String,
      enum: ANALYTICS_TARGET_TYPES,
      default: null
    },
    targetId: {
      type: Schema.Types.ObjectId,
      default: null
    },
    searchKeyword: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: 100,
      default: null
    },
    searchResultsCount: {
      type: Number,
      min: 0,
      default: null
    },
    toolSlug: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: 60,
      default: null
    },
    trafficSource: {
      type: String,
      enum: ANALYTICS_TRAFFIC_SOURCES,
      default: 'direct'
    },
    referrerDomain: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: 120,
      default: null
    },
    utmSource: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: 50,
      default: null
    },
    dateKey: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/
    },
    occurredAt: {
      type: Date,
      required: true,
      default: () => new Date()
    },
    expiresAt: {
      type: Date,
      required: true,
      default: () => new Date(Date.now() + ANALYTICS_EVENT_TTL_MS)
    }
  },
  {
    collection: 'analytics_events',
    versionKey: false
  }
);

analyticsEventSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
analyticsEventSchema.index({ dateKey: 1, portalCode: 1, countryCode: 1, eventType: 1 });
analyticsEventSchema.index({ dateKey: 1, eventType: 1, searchKeyword: 1 });

export const AnalyticsEvent =
  mongoose.models.AnalyticsEvent || mongoose.model('AnalyticsEvent', analyticsEventSchema);

/**
 * @fileoverview Mongoose model for persisted Contact & Official-Source Correction Inquiries (Phase 8.3, OD-56).
 */

import mongoose from 'mongoose';

export const SUPPORT_INQUIRY_CATEGORIES = Object.freeze([
  'GENERAL_SUPPORT',
  'OFFICIAL_SOURCE_CORRECTION',
  'PRIVACY_OR_LEGAL',
  'BUG_REPORT',
  'PARTNERSHIP'
]);

export const SUPPORT_INQUIRY_STATUSES = Object.freeze([
  'NEW',
  'IN_REVIEW',
  'RESOLVED',
  'OPEN',
  'IN_PROGRESS',
  'CLOSED'
]);

const supportInquirySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254
    },
    category: {
      type: String,
      enum: SUPPORT_INQUIRY_CATEGORIES,
      required: true
    },
    portalCode: {
      type: String,
      enum: ['GOV', 'PRIVATE', 'FREELANCE', 'TOOLS', 'BLOG', 'GENERAL'],
      default: 'GENERAL'
    },
    countryCode: {
      type: String,
      trim: true,
      uppercase: true,
      default: null
    },
    referenceUrl: {
      type: String,
      trim: true,
      default: null
    },
    subject: {
      type: String,
      required: true,
      trim: true,
      minlength: 5,
      maxlength: 160
    },
    message: {
      type: String,
      required: true,
      trim: true,
      minlength: 20,
      maxlength: 3000
    },
    submittedByUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    status: {
      type: String,
      enum: SUPPORT_INQUIRY_STATUSES,
      default: 'OPEN'
    },
    resolutionNote: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: null
    },
    handledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    handledAt: {
      type: Date,
      default: null
    },
    isDeleted: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: true,
    versionKey: '__v',
    optimisticConcurrency: true
  }
);

supportInquirySchema.index({ status: 1, createdAt: -1 });
supportInquirySchema.index({ category: 1, status: 1 });
supportInquirySchema.index({ submittedByUserId: 1, createdAt: -1 });

/**
 * Mongoose model for SupportInquiry (`support_inquiries` collection).
 */
export const SupportInquiry = mongoose.model('SupportInquiry', supportInquirySchema);

import mongoose from 'mongoose';

export const ALERT_TARGET_TYPES = Object.freeze(['GOV_POST', 'JOB', 'FREELANCE_PROJECT']);
export const ALERT_TARGET_MODELS = Object.freeze(['GovernmentPost', 'Job', 'FreelanceProject']);
export const ALERT_PORTAL_CODES = Object.freeze(['GOV', 'PRIVATE', 'FREELANCE']);

const alertSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 220
    },
    targetType: {
      type: String,
      enum: ALERT_TARGET_TYPES,
      required: true
    },
    targetId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      refPath: 'targetModel'
    },
    targetModel: {
      type: String,
      enum: ALERT_TARGET_MODELS,
      required: true
    },
    portalCode: {
      type: String,
      enum: ALERT_PORTAL_CODES,
      required: true
    },
    countryCode: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      match: /^[A-Z]{2}$/
    },
    postType: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 40
    },
    isPinned: {
      type: Boolean,
      default: false
    },
    pinnedAt: {
      type: Date,
      default: null
    },
    isActive: {
      type: Boolean,
      default: true
    },
    expiresAt: {
      type: Date,
      default: null
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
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
    optimisticConcurrency: true
  }
);

alertSchema.index({ isActive: 1, isDeleted: 1, isPinned: -1, pinnedAt: -1, createdAt: -1 });
alertSchema.index({ countryCode: 1, portalCode: 1, isDeleted: 1 });
alertSchema.index({ targetType: 1, targetId: 1, isDeleted: 1 });

export const Alert = mongoose.model('Alert', alertSchema);

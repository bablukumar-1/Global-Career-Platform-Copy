import mongoose from 'mongoose';

const sessionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    tokenFamilyId: {
      type: String,
      required: true,
      index: true
    },
    refreshTokenHash: {
      type: String,
      required: true
    },
    previousTokenHash: {
      type: String,
      default: null
    },
    replacedByTokenHash: {
      type: String,
      default: null
    },
    expiresAt: {
      type: Date,
      required: true
    },
    revokedAt: {
      type: Date,
      default: null
    },
    revokedReason: {
      type: String,
      default: null,
      maxlength: 120
    },
    ipAddress: {
      type: String,
      default: null,
      maxlength: 64
    },
    userAgent: {
      type: String,
      default: null,
      maxlength: 512
    }
  },
  {
    timestamps: true,
    versionKey: '__v'
  }
);

sessionSchema.index({ refreshTokenHash: 1 }, { unique: true });
sessionSchema.index({ userId: 1, revokedAt: 1, expiresAt: 1 });
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

/**
 * Mongoose model for refresh-token sessions (`sessions` collection).
 */
export const Session = mongoose.model('Session', sessionSchema);

import mongoose from 'mongoose';

const passwordResetTokenSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    tokenHash: {
      type: String,
      required: true
    },
    expiresAt: {
      type: Date,
      required: true
    },
    usedAt: {
      type: Date,
      default: null
    },
    invalidatedAt: {
      type: Date,
      default: null
    },
    requestedIp: {
      type: String,
      default: null,
      maxlength: 64
    }
  },
  {
    timestamps: true,
    versionKey: '__v'
  }
);

passwordResetTokenSchema.index({ tokenHash: 1 }, { unique: true });
passwordResetTokenSchema.index({ userId: 1, usedAt: 1, invalidatedAt: 1 });
passwordResetTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

/**
 * Mongoose model for one-time password reset tokens (`password_reset_tokens` collection).
 */
export const PasswordResetToken = mongoose.model('PasswordResetToken', passwordResetTokenSchema);

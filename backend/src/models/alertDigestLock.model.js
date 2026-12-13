/**
 * @fileoverview Atomic distributed lock for Phase 8 alert digest scheduler across Node processes.
 */

import mongoose from 'mongoose';

const alertDigestLockSchema = new mongoose.Schema(
  {
    lockKey: {
      type: String,
      required: true,
      unique: true,
      trim: true
    },
    ownerId: {
      type: String,
      required: true
    },
    lockedUntil: {
      type: Date,
      required: true
    }
  },
  {
    collection: 'alert_digest_locks',
    versionKey: false
  }
);

alertDigestLockSchema.index({ lockedUntil: 1 }, { expireAfterSeconds: 0 });

export const AlertDigestLock =
  mongoose.models.AlertDigestLock ||
  mongoose.model('AlertDigestLock', alertDigestLockSchema);

/**
 * @fileoverview Atomic distributed lock model for Phase 6 analytics rollups (OD-50).
 * Prevents duplicate rollup executions across multiple Node processes.
 */

import mongoose from 'mongoose';

const { Schema } = mongoose;

const analyticsRollupLockSchema = new Schema(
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
    collection: 'analytics_rollup_locks',
    versionKey: false
  }
);

analyticsRollupLockSchema.index({ lockedUntil: 1 }, { expireAfterSeconds: 0 });

export const AnalyticsRollupLock =
  mongoose.models.AnalyticsRollupLock ||
  mongoose.model('AnalyticsRollupLock', analyticsRollupLockSchema);

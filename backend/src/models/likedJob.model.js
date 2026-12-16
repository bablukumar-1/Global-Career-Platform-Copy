/**
 * @fileoverview Mongoose model for Liked Private Jobs (`liked_jobs` collection).
 * Enforces one active like per user per job with soft-delete support.
 */

import mongoose from 'mongoose';

const likedJobSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    jobId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Job',
      required: true
    },
    likedAt: {
      type: Date,
      default: Date.now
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
    collection: 'liked_jobs'
  }
);

likedJobSchema.index({ userId: 1, jobId: 1 }, { unique: true });
likedJobSchema.index({ userId: 1, isDeleted: 1, likedAt: -1 });

export const LikedJob = mongoose.model('LikedJob', likedJobSchema);

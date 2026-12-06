import mongoose from 'mongoose';

export const JOB_APPLICATION_STATUSES = Object.freeze([
  'SUBMITTED',
  'APPLICATION_LINK_OPENED',
  'WITHDRAWN'
]);

const jobApplicationSchema = new mongoose.Schema(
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
    applyMode: {
      type: String,
      enum: ['EXTERNAL', 'INTERNAL'],
      required: true
    },
    status: {
      type: String,
      enum: JOB_APPLICATION_STATUSES,
      required: true
    },
    coverNote: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: null
    },
    appliedAt: {
      type: Date,
      default: Date.now
    },
    lastActionAt: {
      type: Date,
      default: Date.now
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

jobApplicationSchema.index({ userId: 1, jobId: 1 }, { unique: true });
jobApplicationSchema.index({ userId: 1, lastActionAt: -1, isDeleted: 1 });

/**
 * Mongoose model for Candidate Job Applications & External Apply Tracking (`job_applications` collection).
 */
export const JobApplication = mongoose.model('JobApplication', jobApplicationSchema);

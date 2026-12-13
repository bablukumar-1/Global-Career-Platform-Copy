import mongoose from 'mongoose';

export const JOB_APPLICATION_REVIEW_STATUSES = Object.freeze([
  'SUBMITTED',
  'UNDER_REVIEW',
  'SHORTLISTED',
  'REJECTED',
  'HIRED'
]);

export const JOB_APPLICATION_STATUSES = Object.freeze([
  ...JOB_APPLICATION_REVIEW_STATUSES,
  'APPLICATION_LINK_OPENED',
  'WITHDRAWN'
]);

const applicationHistorySchema = new mongoose.Schema(
  {
    status: { type: String, enum: JOB_APPLICATION_STATUSES, required: true },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    actorRole: { type: String, required: true, maxlength: 30 },
    note: { type: String, trim: true, maxlength: 1000, default: '' },
    at: { type: Date, default: Date.now }
  },
  { _id: false }
);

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
    employerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employer',
      default: null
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
    screeningAnswers: {
      type: [
        new mongoose.Schema(
          {
            questionId: { type: String, required: true, trim: true, maxlength: 80 },
            questionPrompt: { type: String, required: true, trim: true, maxlength: 300 },
            questionType: {
              type: String,
              required: true,
              enum: ['TEXT', 'YES_NO', 'SINGLE_CHOICE']
            },
            answer: { type: String, required: true, trim: true, maxlength: 1000 }
          },
          { _id: false }
        )
      ],
      default: []
    },
    employerNote: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: null
    },
    reviewedAt: {
      type: Date,
      default: null
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    statusHistory: {
      type: [applicationHistorySchema],
      default: []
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
jobApplicationSchema.index({ jobId: 1, applyMode: 1, status: 1, appliedAt: -1, isDeleted: 1 });
jobApplicationSchema.index({ employerId: 1, applyMode: 1, appliedAt: -1, isDeleted: 1 });

/**
 * Mongoose model for Candidate Job Applications & External Apply Tracking (`job_applications` collection).
 */
export const JobApplication = mongoose.model('JobApplication', jobApplicationSchema);

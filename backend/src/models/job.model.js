import mongoose from 'mongoose';

export const JOB_EMPLOYMENT_TYPES = Object.freeze([
  'FULL_TIME',
  'PART_TIME',
  'CONTRACT',
  'INTERNSHIP'
]);

export const JOB_WORK_MODES = Object.freeze(['ONSITE', 'HYBRID', 'REMOTE']);

export const JOB_PUBLICATION_STATUSES = Object.freeze([
  'DRAFT',
  'PENDING_REVIEW',
  'APPROVED',
  'REJECTED',
  'PUBLISHED',
  'EXPIRED',
  'ARCHIVED'
]);

export const JOB_VERIFICATION_STATUSES = Object.freeze(['PENDING', 'VERIFIED', 'REJECTED']);

export const JOB_SCREENING_QUESTION_TYPES = Object.freeze(['TEXT', 'YES_NO', 'SINGLE_CHOICE']);

const screeningQuestionSchema = new mongoose.Schema(
  {
    questionId: { type: String, required: true, trim: true, maxlength: 80 },
    prompt: { type: String, required: true, trim: true, minlength: 5, maxlength: 300 },
    type: { type: String, required: true, enum: JOB_SCREENING_QUESTION_TYPES },
    required: { type: Boolean, default: false },
    options: { type: [{ type: String, trim: true, maxlength: 120 }], default: [] }
  },
  { _id: false }
);

const jobHistorySchema = new mongoose.Schema(
  {
    action: { type: String, required: true, maxlength: 60 },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    actorRole: { type: String, required: true, maxlength: 30 },
    note: { type: String, trim: true, maxlength: 500, default: '' },
    at: { type: Date, default: Date.now }
  },
  { _id: false }
);

const jobSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 200
    },
    slug: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 240
    },
    employerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employer',
      required: true
    },
    companyName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160
    },
    description: {
      type: String,
      required: true,
      trim: true,
      minlength: 20,
      maxlength: 25000
    },
    responsibilities: {
      type: String,
      trim: true,
      maxlength: 15000,
      default: null
    },
    requirements: {
      type: String,
      trim: true,
      maxlength: 15000,
      default: null
    },
    qualifications: {
      type: String,
      trim: true,
      maxlength: 5000,
      default: null
    },
    additionalInfo: {
      type: String,
      trim: true,
      maxlength: 15000,
      default: null
    },
    employmentType: {
      type: String,
      required: true,
      enum: JOB_EMPLOYMENT_TYPES,
      uppercase: true
    },
    workMode: {
      type: String,
      required: true,
      enum: JOB_WORK_MODES,
      uppercase: true
    },
    experienceMinYears: {
      type: Number,
      min: 0,
      max: 60,
      default: 0
    },
    experienceMaxYears: {
      type: Number,
      min: 0,
      max: 60,
      default: null
    },
    salaryMin: {
      type: Number,
      min: 0,
      default: null
    },
    salaryMax: {
      type: Number,
      min: 0,
      default: null
    },
    salaryCurrency: {
      type: String,
      uppercase: true,
      trim: true,
      maxlength: 10,
      default: null
    },
    salaryPeriod: {
      type: String,
      enum: ['HOURLY', 'MONTHLY', 'YEARLY', null],
      default: 'YEARLY'
    },
    salaryVisible: {
      type: Boolean,
      default: true
    },
    skillIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Skill' }],
      default: []
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      default: null
    },
    countryCode: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      match: /^[A-Z]{2}$/
    },
    stateRegion: {
      type: String,
      trim: true,
      maxlength: 120,
      default: null
    },
    city: {
      type: String,
      trim: true,
      maxlength: 120,
      default: null
    },
    workLocation: {
      type: String,
      trim: true,
      maxlength: 200,
      default: null
    },
    locationIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Location' }],
      default: []
    },
    applyMode: {
      type: String,
      enum: ['EXTERNAL', 'INTERNAL'],
      default: 'EXTERNAL'
    },
    externalApplyUrl: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: null
    },
    sourceName: {
      type: String,
      trim: true,
      maxlength: 160,
      default: null
    },
    sourceUrl: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: null
    },
    verificationStatus: {
      type: String,
      enum: JOB_VERIFICATION_STATUSES,
      default: 'PENDING'
    },
    publicationStatus: {
      type: String,
      enum: JOB_PUBLICATION_STATUSES,
      default: 'DRAFT'
    },
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null
    },
    verifiedAt: {
      type: Date,
      default: null
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    publishedAt: {
      type: Date,
      default: null
    },
    expiresAt: {
      type: Date,
      default: null
    },
    applyClickCount: {
      type: Number,
      min: 0,
      default: 0
    },
    screeningQuestions: {
      type: [screeningQuestionSchema],
      default: []
    },
    screeningQuestionFlags: {
      type: [{ type: String, trim: true, maxlength: 300 }],
      default: []
    },
    auditHistory: {
      type: [jobHistorySchema],
      default: []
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

jobSchema.index({ slug: 1 }, { unique: true });
jobSchema.index({
  publicationStatus: 1,
  verificationStatus: 1,
  countryCode: 1,
  publishedAt: -1
});
jobSchema.index({ employerId: 1, publicationStatus: 1, isDeleted: 1 });
jobSchema.index({ categoryId: 1, employmentType: 1, workMode: 1 });
jobSchema.index({ locationIds: 1 });
jobSchema.index({ skillIds: 1 });

/**
 * Mongoose model for Global Private Jobs (`jobs` collection).
 */
export const Job = mongoose.model('Job', jobSchema);

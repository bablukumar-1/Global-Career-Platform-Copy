import mongoose from 'mongoose';

export const GOV_POST_TYPES = Object.freeze([
  'JOB',
  'RESULT',
  'ADMIT_CARD',
  'ANSWER_KEY',
  'SCHOLARSHIP',
  'ADMISSION',
  'EXAM_CALENDAR',
  'NOTIFICATION'
]);

export const GOV_VERIFICATION_STATUSES = Object.freeze([
  'DRAFT',
  'PENDING_VERIFICATION',
  'VERIFIED',
  'REJECTED',
  'PUBLISHED',
  'EXPIRED',
  'ARCHIVED'
]);

const verificationHistorySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: GOV_VERIFICATION_STATUSES,
      required: true
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    actorRole: {
      type: String,
      required: true,
      maxlength: 30
    },
    note: {
      type: String,
      trim: true,
      maxlength: 500,
      default: ''
    },
    at: {
      type: Date,
      default: Date.now
    }
  },
  { _id: false }
);

const governmentPostSchema = new mongoose.Schema(
  {
    postType: {
      type: String,
      required: true,
      enum: GOV_POST_TYPES,
      uppercase: true
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 220
    },
    slug: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 240
    },
    departmentName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 180
    },
    countryCode: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      match: /^[A-Z]{2}$/
    },
    isNational: {
      type: Boolean,
      default: false
    },
    locationIds: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'Location'
        }
      ],
      default: []
    },
    vacancyCount: {
      type: Number,
      min: 0,
      default: null
    },
    qualification: {
      type: String,
      trim: true,
      maxlength: 400,
      default: null
    },
    eligibilityCriteria: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: null
    },
    ageLimit: {
      type: String,
      trim: true,
      maxlength: 200,
      default: null
    },
    salaryPayScale: {
      type: String,
      trim: true,
      maxlength: 200,
      default: null
    },
    applicationFee: {
      type: String,
      trim: true,
      maxlength: 400,
      default: null
    },
    applicationStartDate: {
      type: Date,
      default: null
    },
    lastDate: {
      type: Date,
      default: null
    },
    examDate: {
      type: Date,
      default: null
    },
    notificationDate: {
      type: Date,
      default: null
    },
    officialNotificationUrl: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: null
    },
    officialApplicationUrl: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: null
    },
    sourceOrganization: {
      type: String,
      required: true,
      trim: true,
      maxlength: 180
    },
    sourceUrl: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000
    },
    verificationStatus: {
      type: String,
      enum: GOV_VERIFICATION_STATUSES,
      default: 'DRAFT'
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
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null
    },
    verificationHistory: {
      type: [verificationHistorySchema],
      default: []
    },
    publishedAt: {
      type: Date,
      default: null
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

governmentPostSchema.index({ countryCode: 1, postType: 1, slug: 1 }, { unique: true });
governmentPostSchema.index({
  countryCode: 1,
  postType: 1,
  verificationStatus: 1,
  publishedAt: -1
});
governmentPostSchema.index({ verificationStatus: 1, lastDate: 1 });
governmentPostSchema.index({ verificationStatus: 1, isDeleted: 1, publishedAt: -1 });
governmentPostSchema.index({ locationIds: 1 });

/**
 * Mongoose model for Government Portal listings (`government_posts` collection).
 */
export const GovernmentPost = mongoose.model('GovernmentPost', governmentPostSchema);

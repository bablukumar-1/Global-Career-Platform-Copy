import mongoose from 'mongoose';

const employerSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    companyName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 160
    },
    slug: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 180
    },
    description: {
      type: String,
      trim: true,
      maxlength: 3000,
      default: ''
    },
    website: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null
    },
    industryCategoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      default: null
    },
    companySize: {
      type: String,
      enum: ['1-10', '11-50', '51-200', '201-500', '501-1000', '1000+', null],
      default: null
    },
    countryCode: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      match: /^[A-Z]{2}$/
    },
    locationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Location',
      default: null
    },
    logoUrl: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null
    },
    contactEmail: {
      type: String,
      lowercase: true,
      trim: true,
      maxlength: 254,
      default: null
    },
    contactPhone: {
      type: String,
      trim: true,
      maxlength: 30,
      default: null
    },
    verificationStatus: {
      type: String,
      enum: ['PENDING', 'MORE_INFO_REQUIRED', 'VERIFIED', 'REJECTED'],
      default: 'PENDING'
    },
    verificationNote: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: null
    },
    verifiedAt: {
      type: Date,
      default: null
    },
    rejectedAt: {
      type: Date,
      default: null
    },
    moreInfoRequestedAt: {
      type: Date,
      default: null
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    ratingAverage: {
      type: Number,
      default: 0,
      min: 0,
      max: 5
    },
    ratingCount: {
      type: Number,
      default: 0,
      min: 0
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

employerSchema.index({ userId: 1 }, { unique: true });
employerSchema.index({ slug: 1 }, { unique: true });
employerSchema.index({ verificationStatus: 1, countryCode: 1, isDeleted: 1 });

/**
 * Mongoose model for Private Job Employers (`employers` collection).
 */
export const Employer = mongoose.model('Employer', employerSchema);

/**
 * @fileoverview Mongoose model for Freelancer public & self-service profiles (`freelancer_profiles` collection).
 */

import mongoose from 'mongoose';

export const FREELANCER_PRICING_MODELS = Object.freeze(['HOURLY', 'FIXED', 'BOTH']);
export const FREELANCER_CURRENCIES = Object.freeze(['USD', 'INR', 'AED', 'GBP', 'RUB', 'EUR']);
export const FREELANCER_AVAILABILITY_STATUSES = Object.freeze(['AVAILABLE', 'BUSY', 'UNAVAILABLE']);
export const FREELANCER_LANGUAGE_PROFICIENCIES = Object.freeze([
  'BASIC',
  'CONVERSATIONAL',
  'FLUENT',
  'NATIVE'
]);
export const FREELANCER_MODERATION_STATUSES = Object.freeze([
  'PENDING_REVIEW',
  'APPROVED',
  'REJECTED',
  'HIDDEN'
]);

const languageSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 60
    },
    proficiency: {
      type: String,
      enum: FREELANCER_LANGUAGE_PROFICIENCIES,
      default: 'FLUENT'
    }
  },
  { _id: false }
);

const portfolioItemSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120
    },
    description: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: ''
    },
    projectUrl: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null
    },
    repositoryUrl: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null
    },
    imageUrl: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null
    },
    skillsUsed: {
      type: [
        {
          type: String,
          trim: true,
          maxlength: 60
        }
      ],
      default: []
    }
  },
  { _id: false }
);

const educationSchema = new mongoose.Schema(
  {
    institution: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 140
    },
    degree: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120
    },
    fieldOfStudy: {
      type: String,
      trim: true,
      maxlength: 120,
      default: ''
    },
    startYear: {
      type: Number,
      min: 1950,
      max: 2100,
      default: null
    },
    endYear: {
      type: Number,
      min: 1950,
      max: 2100,
      default: null
    }
  },
  { _id: false }
);

const certificationSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 140
    },
    issuer: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 140
    },
    issueYear: {
      type: Number,
      min: 1950,
      max: 2100,
      default: null
    },
    credentialUrl: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null
    }
  },
  { _id: false }
);

const freelancerProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    username: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      match: /^[a-z0-9][a-z0-9-]{2,39}$/
    },
    displayName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120
    },
    profilePhotoUrl: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null
    },
    headline: {
      type: String,
      trim: true,
      maxlength: 140,
      default: ''
    },
    bio: {
      type: String,
      trim: true,
      maxlength: 4000,
      default: ''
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
    experienceYears: {
      type: Number,
      min: 0,
      max: 60,
      default: 0
    },
    categoryIds: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'Category'
        }
      ],
      default: []
    },
    skillIds: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'Skill'
        }
      ],
      default: []
    },
    languages: {
      type: [languageSchema],
      default: []
    },
    pricingModel: {
      type: String,
      enum: FREELANCER_PRICING_MODELS,
      default: 'HOURLY'
    },
    hourlyRate: {
      type: Number,
      min: 0,
      default: null
    },
    fixedStartingPrice: {
      type: Number,
      min: 0,
      default: null
    },
    currency: {
      type: String,
      enum: FREELANCER_CURRENCIES,
      default: 'USD'
    },
    availabilityStatus: {
      type: String,
      enum: FREELANCER_AVAILABILITY_STATUSES,
      default: 'AVAILABLE'
    },
    portfolioItems: {
      type: [portfolioItemSchema],
      default: []
    },
    education: {
      type: [educationSchema],
      default: []
    },
    certifications: {
      type: [certificationSchema],
      default: []
    },
    isComplete: {
      type: Boolean,
      default: false
    },
    isPublic: {
      type: Boolean,
      default: true
    },
    moderationStatus: {
      type: String,
      enum: FREELANCER_MODERATION_STATUSES,
      default: 'PENDING_REVIEW'
    },
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null
    },
    moderationNote: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null
    },
    moderatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    moderatedAt: {
      type: Date,
      default: null
    },
    submittedAt: {
      type: Date,
      default: null
    },
    completedProjectsCount: {
      type: Number,
      min: 0,
      default: 0
    },
    ratingAverage: {
      type: Number,
      min: 0,
      max: 5,
      default: 0
    },
    ratingCount: {
      type: Number,
      min: 0,
      default: 0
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
    optimisticConcurrency: true,
    collection: 'freelancer_profiles'
  }
);

freelancerProfileSchema.index({ userId: 1 }, { unique: true });
freelancerProfileSchema.index({ username: 1 }, { unique: true });
freelancerProfileSchema.index({
  isDeleted: 1,
  isPublic: 1,
  isComplete: 1,
  moderationStatus: 1,
  countryCode: 1,
  availabilityStatus: 1,
  updatedAt: -1
});
freelancerProfileSchema.index({ skillIds: 1, isDeleted: 1, isPublic: 1, moderationStatus: 1 });
freelancerProfileSchema.index({ categoryIds: 1, isDeleted: 1, isPublic: 1, moderationStatus: 1 });
freelancerProfileSchema.index({ moderationStatus: 1, countryCode: 1, isDeleted: 1, updatedAt: -1 });

export const FreelancerProfile = mongoose.model('FreelancerProfile', freelancerProfileSchema);

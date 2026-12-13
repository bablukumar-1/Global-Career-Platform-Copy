/**
 * @fileoverview Mongoose model for Freelance Projects (`freelance_projects` collection) — Phase 4.2.
 */

import mongoose from 'mongoose';
import { FREELANCER_CURRENCIES } from './freelancerProfile.model.js';

export const PROJECT_PRICING_TYPES = Object.freeze(['FIXED', 'HOURLY']);
export const PROJECT_EXPERIENCE_LEVELS = Object.freeze(['ENTRY', 'INTERMEDIATE', 'EXPERT']);
export const PROJECT_ESTIMATED_DURATIONS = Object.freeze([
  'LESS_THAN_1_MONTH',
  '1_TO_3_MONTHS',
  '3_TO_6_MONTHS',
  'MORE_THAN_6_MONTHS'
]);
export const PROJECT_WORK_MODES = Object.freeze(['REMOTE', 'HYBRID', 'ONSITE']);
export const PROJECT_MODERATION_STATUSES = Object.freeze([
  'DRAFT',
  'PENDING_REVIEW',
  'APPROVED',
  'REJECTED',
  'HIDDEN'
]);
export const PROJECT_LIFECYCLE_STATUSES = Object.freeze([
  'OPEN',
  'IN_PROGRESS',
  'COMPLETED',
  'CLOSED',
  'CANCELLED'
]);
export const PROJECT_LIFECYCLE_STAGES = Object.freeze([
  'ACTIVE',
  'COMPLETION_REQUESTED',
  'CANCELLATION_REQUESTED',
  'DISPUTED'
]);
export const PROJECT_DISPUTE_STATUSES = Object.freeze(['NONE', 'OPEN', 'RESOLVED']);

const deliverableLinkSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    url: { type: String, required: true, trim: true, maxlength: 500 }
  },
  { _id: false }
);

const projectActivitySchema = new mongoose.Schema(
  {
    type: { type: String, required: true, trim: true, maxlength: 60 },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    actorRole: { type: String, required: true, trim: true, maxlength: 30 },
    summary: { type: String, required: true, trim: true, maxlength: 1000 },
    links: { type: [deliverableLinkSchema], default: [] },
    at: { type: Date, default: Date.now }
  },
  { _id: false }
);

const freelanceProjectSchema = new mongoose.Schema(
  {
    clientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    clientProfileId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ClientProfile',
      default: null
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 10,
      maxlength: 140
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
      required: true,
      trim: true,
      minlength: 50,
      maxlength: 8000
    },
    requirements: {
      type: String,
      trim: true,
      maxlength: 4000,
      default: ''
    },
    deliverables: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: ''
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      required: true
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
    pricingType: {
      type: String,
      enum: PROJECT_PRICING_TYPES,
      default: 'FIXED'
    },
    budgetMin: {
      type: Number,
      required: true,
      min: 0
    },
    budgetMax: {
      type: Number,
      required: true,
      min: 0
    },
    currency: {
      type: String,
      enum: FREELANCER_CURRENCIES,
      default: 'USD'
    },
    experienceLevel: {
      type: String,
      enum: PROJECT_EXPERIENCE_LEVELS,
      default: 'INTERMEDIATE'
    },
    estimatedDuration: {
      type: String,
      enum: PROJECT_ESTIMATED_DURATIONS,
      default: '1_TO_3_MONTHS'
    },
    deadlineAt: {
      type: Date,
      default: null
    },
    workMode: {
      type: String,
      enum: PROJECT_WORK_MODES,
      default: 'REMOTE'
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
    moderationStatus: {
      type: String,
      enum: PROJECT_MODERATION_STATUSES,
      default: 'DRAFT'
    },
    projectStatus: {
      type: String,
      enum: PROJECT_LIFECYCLE_STATUSES,
      default: 'OPEN'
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
    publishedAt: {
      type: Date,
      default: null
    },
    closedAt: {
      type: Date,
      default: null
    },
    closedReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null
    },
    proposalCount: {
      type: Number,
      min: 0,
      default: 0
    },
    acceptedProposalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FreelanceProposal',
      default: null
    },
    acceptedFreelancerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    startedAt: {
      type: Date,
      default: null
    },
    lifecycleStage: {
      type: String,
      enum: PROJECT_LIFECYCLE_STAGES,
      default: 'ACTIVE'
    },
    completionRequestedAt: {
      type: Date,
      default: null
    },
    completionNote: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: null
    },
    completionDeliverables: {
      type: [deliverableLinkSchema],
      default: []
    },
    completedAt: {
      type: Date,
      default: null
    },
    cancellationRequestedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    cancellationRequestedAt: {
      type: Date,
      default: null
    },
    cancellationReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null
    },
    disputeStatus: {
      type: String,
      enum: PROJECT_DISPUTE_STATUSES,
      default: 'NONE'
    },
    disputeReason: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: null
    },
    disputeOpenedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    disputeOpenedAt: {
      type: Date,
      default: null
    },
    disputeResolutionNote: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: null
    },
    disputeResolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    disputeResolvedAt: {
      type: Date,
      default: null
    },
    activityLog: {
      type: [projectActivitySchema],
      default: []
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
    collection: 'freelance_projects'
  }
);

freelanceProjectSchema.index({ slug: 1 }, { unique: true });
freelanceProjectSchema.index({ clientId: 1, isDeleted: 1, updatedAt: -1 });
freelanceProjectSchema.index({
  isDeleted: 1,
  moderationStatus: 1,
  projectStatus: 1,
  countryCode: 1,
  workMode: 1,
  publishedAt: -1
});
freelanceProjectSchema.index({
  categoryId: 1,
  isDeleted: 1,
  moderationStatus: 1,
  projectStatus: 1,
  publishedAt: -1
});
freelanceProjectSchema.index({ skillIds: 1, isDeleted: 1, moderationStatus: 1, projectStatus: 1 });
freelanceProjectSchema.index({ moderationStatus: 1, countryCode: 1, isDeleted: 1, submittedAt: -1 });

export const FreelanceProject = mongoose.model('FreelanceProject', freelanceProjectSchema);

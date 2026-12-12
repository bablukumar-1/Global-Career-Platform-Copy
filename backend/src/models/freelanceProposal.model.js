/**
 * @fileoverview Mongoose model for Freelance Proposals (`freelance_proposals` collection) — Phase 4.3.
 */

import mongoose from 'mongoose';
import { FREELANCER_CURRENCIES } from './freelancerProfile.model.js';

export const PROPOSAL_STATUSES = Object.freeze([
  'SUBMITTED',
  'SHORTLISTED',
  'REJECTED',
  'WITHDRAWN',
  'ACCEPTED'
]);

const portfolioRefSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120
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
    }
  },
  { _id: false }
);

const freelanceProposalSchema = new mongoose.Schema(
  {
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FreelanceProject',
      required: true
    },
    clientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    freelancerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    freelancerProfileId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FreelancerProfile',
      required: true
    },
    status: {
      type: String,
      enum: PROPOSAL_STATUSES,
      default: 'SUBMITTED'
    },
    proposedAmount: {
      type: Number,
      required: true,
      min: 0.01
    },
    currency: {
      type: String,
      enum: FREELANCER_CURRENCIES,
      required: true
    },
    deliveryDays: {
      type: Number,
      required: true,
      min: 1,
      max: 365
    },
    coverLetter: {
      type: String,
      required: true,
      trim: true,
      minlength: 50,
      maxlength: 4000
    },
    portfolioReferences: {
      type: [portfolioRefSchema],
      default: []
    },
    resubmissionCount: {
      type: Number,
      min: 0,
      max: 1,
      default: 0
    },
    submittedAt: {
      type: Date,
      default: Date.now
    },
    withdrawnAt: {
      type: Date,
      default: null
    },
    revisedAt: {
      type: Date,
      default: null
    },
    shortlistedAt: {
      type: Date,
      default: null
    },
    rejectedAt: {
      type: Date,
      default: null
    },
    acceptedAt: {
      type: Date,
      default: null
    },
    clientNote: {
      type: String,
      trim: true,
      maxlength: 500,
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
    optimisticConcurrency: true,
    collection: 'freelance_proposals'
  }
);

freelanceProposalSchema.index({ projectId: 1, freelancerId: 1 }, { unique: true });
freelanceProposalSchema.index(
  { projectId: 1 },
  { unique: true, partialFilterExpression: { status: 'ACCEPTED', isDeleted: false } }
);
freelanceProposalSchema.index({ projectId: 1, status: 1, isDeleted: 1, createdAt: -1 });
freelanceProposalSchema.index({ freelancerId: 1, status: 1, isDeleted: 1, updatedAt: -1 });

export const FreelanceProposal = mongoose.model('FreelanceProposal', freelanceProposalSchema);

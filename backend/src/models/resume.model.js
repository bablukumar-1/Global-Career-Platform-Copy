/**
 * @fileoverview Mongoose model for Structured User Resumes (`resumes` collection — Phase 5.2, OD-42).
 * Enforces user ownership, bounded sub-documents, and unique default resume per user.
 */

import mongoose from 'mongoose';

export const RESUME_TEMPLATES = Object.freeze(['CLASSIC', 'MODERN', 'MINIMAL']);

const experienceItemSchema = new mongoose.Schema(
  {
    company: { type: String, required: true, trim: true, maxlength: 140 },
    role: { type: String, required: true, trim: true, maxlength: 140 },
    location: { type: String, trim: true, maxlength: 120, default: '' },
    startDate: { type: String, required: true, trim: true, maxlength: 30 },
    endDate: { type: String, trim: true, maxlength: 30, default: 'Present' },
    highlights: { type: String, trim: true, maxlength: 1500, default: '' }
  },
  { _id: false }
);

const educationItemSchema = new mongoose.Schema(
  {
    institution: { type: String, required: true, trim: true, maxlength: 140 },
    degree: { type: String, required: true, trim: true, maxlength: 140 },
    fieldOfStudy: { type: String, trim: true, maxlength: 120, default: '' },
    startYear: { type: String, trim: true, maxlength: 12, default: '' },
    endYear: { type: String, trim: true, maxlength: 12, default: '' }
  },
  { _id: false }
);

const projectItemSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 140 },
    summary: { type: String, trim: true, maxlength: 800, default: '' },
    url: { type: String, trim: true, maxlength: 500, default: null }
  },
  { _id: false }
);

const resumeSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120
    },
    templateKey: {
      type: String,
      enum: RESUME_TEMPLATES,
      default: 'CLASSIC'
    },
    personalInfo: {
      fullName: { type: String, required: true, trim: true, maxlength: 120 },
      headline: { type: String, trim: true, maxlength: 160, default: '' },
      email: { type: String, trim: true, maxlength: 160, default: '' },
      phone: { type: String, trim: true, maxlength: 40, default: '' },
      locationLabel: { type: String, trim: true, maxlength: 120, default: '' },
      portfolioUrl: { type: String, trim: true, maxlength: 500, default: null },
      linkedinUrl: { type: String, trim: true, maxlength: 500, default: null }
    },
    summary: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: ''
    },
    experience: {
      type: [experienceItemSchema],
      default: []
    },
    education: {
      type: [educationItemSchema],
      default: []
    },
    skills: {
      type: [String],
      default: []
    },
    projects: {
      type: [projectItemSchema],
      default: []
    },
    certifications: {
      type: [String],
      default: []
    },
    languages: {
      type: [String],
      default: []
    },
    isDefault: {
      type: Boolean,
      default: false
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
    collection: 'resumes'
  }
);

resumeSchema.index({ userId: 1, isDeleted: 1, updatedAt: -1 });
resumeSchema.index(
  { userId: 1, isDefault: 1 },
  { unique: true, partialFilterExpression: { isDefault: true, isDeleted: false } }
);

export const Resume = mongoose.model('Resume', resumeSchema);

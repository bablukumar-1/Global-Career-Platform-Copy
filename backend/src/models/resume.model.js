/**
 * @fileoverview Mongoose model for Structured User Resumes (`resumes` collection — Phase 5.2 + Part B Upgrade).
 * Enforces user ownership, bounded sub-documents, and unique default resume per user.
 */

import mongoose from 'mongoose';

export const RESUME_TEMPLATES = Object.freeze([
  'MODERN_PROFESSIONAL',
  'ATS_FRIENDLY',
  'MINIMAL',
  'FRESHER',
  'EXPERIENCED',
  'CORPORATE',
  'CREATIVE',
  'TWO_COLUMN',
  // Legacy template keys preserved for existing documents
  'CLASSIC',
  'MODERN'
]);

export const DEFAULT_SECTION_ORDER = Object.freeze([
  'summary',
  'experience',
  'education',
  'skills',
  'projects',
  'certifications',
  'achievements',
  'internships',
  'volunteer',
  'publications',
  'languages',
  'interests',
  'references',
  'customSections'
]);

const experienceItemSchema = new mongoose.Schema(
  {
    company: { type: String, required: true, trim: true, maxlength: 140 },
    role: { type: String, required: true, trim: true, maxlength: 140 },
    location: { type: String, trim: true, maxlength: 120, default: '' },
    startDate: { type: String, required: true, trim: true, maxlength: 30 },
    endDate: { type: String, trim: true, maxlength: 30, default: 'Present' },
    isCurrent: { type: Boolean, default: false },
    highlights: { type: String, trim: true, maxlength: 2000, default: '' },
    achievements: { type: String, trim: true, maxlength: 1500, default: '' }
  },
  { _id: false }
);

const educationItemSchema = new mongoose.Schema(
  {
    institution: { type: String, required: true, trim: true, maxlength: 140 },
    degree: { type: String, required: true, trim: true, maxlength: 140 },
    fieldOfStudy: { type: String, trim: true, maxlength: 120, default: '' },
    startYear: { type: String, trim: true, maxlength: 12, default: '' },
    endYear: { type: String, trim: true, maxlength: 12, default: '' },
    grade: { type: String, trim: true, maxlength: 40, default: '' }
  },
  { _id: false }
);

const projectItemSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 140 },
    summary: { type: String, trim: true, maxlength: 1000, default: '' },
    technologies: { type: [String], default: [] },
    url: { type: String, trim: true, maxlength: 500, default: null },
    githubUrl: { type: String, trim: true, maxlength: 500, default: null },
    demoUrl: { type: String, trim: true, maxlength: 500, default: null }
  },
  { _id: false }
);

const certificationItemSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 160 },
    issuer: { type: String, trim: true, maxlength: 140, default: '' },
    issueDate: { type: String, trim: true, maxlength: 30, default: '' },
    credentialUrl: { type: String, trim: true, maxlength: 500, default: null }
  },
  { _id: false }
);

const customLinkSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true, maxlength: 60 },
    url: { type: String, required: true, trim: true, maxlength: 500 }
  },
  { _id: false }
);

const customSectionSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, trim: true, maxlength: 60 },
    title: { type: String, required: true, trim: true, maxlength: 100 },
    items: { type: [String], default: [] }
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
      default: 'MODERN_PROFESSIONAL'
    },
    personalInfo: {
      fullName: { type: String, required: true, trim: true, maxlength: 120 },
      headline: { type: String, trim: true, maxlength: 160, default: '' },
      email: { type: String, trim: true, maxlength: 160, default: '' },
      phone: { type: String, trim: true, maxlength: 40, default: '' },
      country: { type: String, trim: true, maxlength: 80, default: '' },
      locationLabel: { type: String, trim: true, maxlength: 120, default: '' },
      photoDataUrl: { type: String, trim: true, maxlength: 450000, default: null },
      portfolioUrl: { type: String, trim: true, maxlength: 500, default: null },
      linkedinUrl: { type: String, trim: true, maxlength: 500, default: null },
      githubUrl: { type: String, trim: true, maxlength: 500, default: null },
      otherLinks: { type: [customLinkSchema], default: [] }
    },
    summary: {
      type: String,
      trim: true,
      maxlength: 2500,
      default: ''
    },
    careerObjective: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: ''
    },
    strengths: {
      type: [String],
      default: []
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
    skillGroups: {
      technical: { type: [String], default: [] },
      soft: { type: [String], default: [] },
      proficiencies: {
        type: [
          new mongoose.Schema(
            {
              name: { type: String, required: true, trim: true, maxlength: 60 },
              level: {
                type: String,
                enum: ['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT'],
                default: 'INTERMEDIATE'
              }
            },
            { _id: false }
          )
        ],
        default: []
      }
    },
    projects: {
      type: [projectItemSchema],
      default: []
    },
    certifications: {
      type: [String],
      default: []
    },
    certificationItems: {
      type: [certificationItemSchema],
      default: []
    },
    languages: {
      type: [String],
      default: []
    },
    awards: {
      type: [String],
      default: []
    },
    achievements: {
      type: [String],
      default: []
    },
    volunteer: {
      type: [String],
      default: []
    },
    internships: {
      type: [String],
      default: []
    },
    publications: {
      type: [String],
      default: []
    },
    interests: {
      type: [String],
      default: []
    },
    referencesText: {
      type: String,
      trim: true,
      maxlength: 800,
      default: ''
    },
    customSections: {
      type: [customSectionSchema],
      default: []
    },
    designSettings: {
      primaryColor: { type: String, trim: true, maxlength: 20, default: '#1e3a8a' },
      headingColor: { type: String, trim: true, maxlength: 20, default: '#0f172a' },
      textColor: { type: String, trim: true, maxlength: 20, default: '#334155' },
      fontFamily: { type: String, trim: true, maxlength: 40, default: 'NUNITO_SANS' },
      fontSize: { type: String, enum: ['COMPACT', 'STANDARD', 'COMFORTABLE'], default: 'STANDARD' },
      lineSpacing: { type: String, enum: ['TIGHT', 'NORMAL', 'RELAXED'], default: 'NORMAL' },
      showPhoto: { type: Boolean, default: true }
    },
    sectionOrder: {
      type: [String],
      default: () => [...DEFAULT_SECTION_ORDER]
    },
    hiddenSections: {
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

import mongoose from 'mongoose';
import { JOB_EMPLOYMENT_TYPES, JOB_WORK_MODES } from './job.model.js';

const jobSeekerProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    skillIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Skill' }],
      default: []
    },
    qualifications: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null
    },
    experienceYears: {
      type: Number,
      min: 0,
      max: 60,
      default: null
    },
    preferredCountries: {
      type: [
        {
          type: String,
          uppercase: true,
          trim: true,
          match: /^[A-Z]{2}$/
        }
      ],
      default: []
    },
    preferredLocationIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Location' }],
      default: []
    },
    preferredEmploymentTypes: {
      type: [{ type: String, enum: JOB_EMPLOYMENT_TYPES, uppercase: true }],
      default: []
    },
    preferredWorkModes: {
      type: [{ type: String, enum: JOB_WORK_MODES, uppercase: true }],
      default: []
    }
  },
  {
    timestamps: true,
    versionKey: '__v',
    optimisticConcurrency: true
  }
);

jobSeekerProfileSchema.index({ userId: 1 }, { unique: true });

/**
 * Mongoose model for Job Seeker Preferences & Profile (`job_seeker_profiles` collection).
 */
export const JobSeekerProfile = mongoose.model('JobSeekerProfile', jobSeekerProfileSchema);

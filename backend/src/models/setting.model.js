import mongoose from 'mongoose';

const settingSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 80
    },
    value: {
      type: mongoose.Schema.Types.Mixed,
      required: true
    },
    description: {
      type: String,
      trim: true,
      maxlength: 300,
      default: ''
    },
    isPublic: {
      type: Boolean,
      default: false
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    }
  },
  {
    timestamps: true,
    versionKey: '__v',
    optimisticConcurrency: true
  }
);

settingSchema.index({ key: 1 }, { unique: true });

/**
 * Mongoose model for Owner-controlled platform settings (`settings` collection).
 */
export const Setting = mongoose.model('Setting', settingSchema);

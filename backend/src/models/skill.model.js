import mongoose from 'mongoose';

const skillSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 80
    },
    normalizedName: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 80
    },
    slug: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 100
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      default: null
    },
    isActive: {
      type: Boolean,
      default: true
    },
    isDeleted: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: true,
    versionKey: '__v',
    optimisticConcurrency: true
  }
);

skillSchema.index({ normalizedName: 1 }, { unique: true });
skillSchema.index({ slug: 1 }, { unique: true });
skillSchema.index({ isActive: 1, isDeleted: 1, name: 1 });

/**
 * Mongoose model for normalized skills (`skills` collection).
 */
export const Skill = mongoose.model('Skill', skillSchema);

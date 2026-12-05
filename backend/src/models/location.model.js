import mongoose from 'mongoose';

const locationSchema = new mongoose.Schema(
  {
    countryCode: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      match: /^[A-Z]{2}$/
    },
    levelKey: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 60
    },
    levelDepth: {
      type: Number,
      required: true,
      min: 1,
      max: 10
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 120
    },
    slug: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 140
    },
    code: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: 40,
      default: null
    },
    parentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Location',
      default: null
    },
    ancestorIds: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'Location'
        }
      ],
      default: []
    },
    isActive: {
      type: Boolean,
      default: true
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

locationSchema.index({ countryCode: 1, parentId: 1, slug: 1 }, { unique: true });
locationSchema.index({ countryCode: 1, levelDepth: 1, isActive: 1, isDeleted: 1 });
locationSchema.index({ ancestorIds: 1 });
locationSchema.index({ countryCode: 1, name: 1 });

/**
 * Mongoose model for configurable multi-country location hierarchies (`locations` collection).
 */
export const Location = mongoose.model('Location', locationSchema);

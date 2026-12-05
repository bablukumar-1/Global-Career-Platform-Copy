import mongoose from 'mongoose';
import { PORTAL_SCOPES } from '../modules/rbac/rbac.constants.js';

const categorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100
    },
    slug: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 120
    },
    description: {
      type: String,
      trim: true,
      maxlength: 300,
      default: ''
    },
    portalScope: {
      type: [
        {
          type: String,
          enum: PORTAL_SCOPES
        }
      ],
      default: []
    },
    parentId: {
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

categorySchema.index({ slug: 1 }, { unique: true });
categorySchema.index({ portalScope: 1, isActive: 1, isDeleted: 1 });

/**
 * Mongoose model for portal categories (`categories` collection).
 */
export const Category = mongoose.model('Category', categorySchema);

import mongoose from 'mongoose';
import { ALL_ROLES } from '../modules/rbac/rbac.constants.js';

const roleSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      enum: ALL_ROLES,
      uppercase: true,
      trim: true
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80
    },
    description: {
      type: String,
      trim: true,
      maxlength: 300,
      default: ''
    },
    defaultPermissions: {
      type: [String],
      default: []
    },
    isSystemRole: {
      type: Boolean,
      default: true
    }
  },
  {
    timestamps: true,
    versionKey: '__v'
  }
);

roleSchema.index({ code: 1 }, { unique: true });

/**
 * Mongoose model for system roles (`roles` collection).
 */
export const Role = mongoose.model('Role', roleSchema);

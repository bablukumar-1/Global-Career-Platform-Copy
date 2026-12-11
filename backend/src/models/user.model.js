import mongoose from 'mongoose';
import { ADMIN_PERMISSIONS, ALL_ROLES, PORTAL_SCOPES } from '../modules/rbac/rbac.constants.js';

const delegatedScopeSchema = new mongoose.Schema(
  {
    portals: {
      type: [
        {
          type: String,
          enum: PORTAL_SCOPES
        }
      ],
      default: []
    },
    countries: {
      type: [
        {
          type: String,
          uppercase: true,
          trim: true,
          match: /^[A-Z]{2}$/
        }
      ],
      default: []
    }
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 254
    },
    passwordHash: {
      type: String,
      required: true,
      select: false
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120
    },
    phone: {
      type: String,
      trim: true,
      maxlength: 30,
      default: null
    },
    countryCode: {
      type: String,
      uppercase: true,
      trim: true,
      match: /^[A-Z]{2}$/,
      default: null
    },
    roleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Role',
      default: null
    },
    roleCode: {
      type: String,
      required: true,
      enum: ALL_ROLES,
      uppercase: true
    },
    delegatedPermissions: {
      type: [
        {
          type: String,
          enum: ADMIN_PERMISSIONS
        }
      ],
      default: []
    },
    delegatedScope: {
      type: delegatedScopeSchema,
      default: () => ({ portals: [], countries: [] })
    },
    isEmailVerified: {
      type: Boolean,
      default: false
    },
    status: {
      type: String,
      enum: ['ACTIVE', 'SUSPENDED', 'DELETED'],
      default: 'ACTIVE'
    },
    failedLoginAttempts: {
      type: Number,
      default: 0,
      min: 0
    },
    lockUntil: {
      type: Date,
      default: null
    },
    lastLoginAt: {
      type: Date,
      default: null
    },
    isDeleted: {
      type: Boolean,
      default: false
    },
    deletedAt: {
      type: Date,
      default: null
    },
    deletedBy: {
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

userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ roleCode: 1, status: 1, isDeleted: 1 });
userSchema.index({ isDeleted: 1, createdAt: -1 });
userSchema.index({ countryCode: 1, isDeleted: 1 });
// Enforces at most one active OWNER account at the database level (prevents concurrent bootstrap races)
userSchema.index(
  { roleCode: 1 },
  {
    unique: true,
    partialFilterExpression: { roleCode: 'OWNER', isDeleted: false },
    name: 'unique_active_owner'
  }
);

/**
 * Returns a sanitized public/authenticated user representation without passwordHash or lock internals.
 *
 * @param {import('mongoose').Document} userDoc - User Mongoose document.
 * @returns {Record<string, unknown>}
 */
export function toSafeUser(userDoc) {
  return {
    id: userDoc._id.toString(),
    email: userDoc.email,
    fullName: userDoc.fullName,
    phone: userDoc.phone ?? null,
    countryCode: userDoc.countryCode ?? null,
    roleCode: userDoc.roleCode,
    delegatedPermissions: userDoc.roleCode === 'ADMIN' ? userDoc.delegatedPermissions || [] : [],
    delegatedScope:
      userDoc.roleCode === 'ADMIN'
        ? {
            portals: userDoc.delegatedScope?.portals || [],
            countries: userDoc.delegatedScope?.countries || []
          }
        : { portals: [], countries: [] },
    isEmailVerified: Boolean(userDoc.isEmailVerified),
    status: userDoc.status,
    lastLoginAt: userDoc.lastLoginAt ?? null,
    version: userDoc.__v,
    createdAt: userDoc.createdAt,
    updatedAt: userDoc.updatedAt
  };
}

/**
 * Mongoose model for platform users (`users` collection).
 */
export const User = mongoose.model('User', userSchema);

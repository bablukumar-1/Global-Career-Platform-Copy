/**
 * @fileoverview Mongoose model for lightweight optional/auto-initialized Client profiles (OD-24).
 */

import mongoose from 'mongoose';

export const CLIENT_TYPES = Object.freeze(['INDIVIDUAL', 'COMPANY']);

const clientProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    displayName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120
    },
    clientType: {
      type: String,
      enum: CLIENT_TYPES,
      default: 'INDIVIDUAL'
    },
    companyName: {
      type: String,
      trim: true,
      maxlength: 140,
      default: null
    },
    countryCode: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      match: /^[A-Z]{2}$/
    },
    locationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Location',
      default: null
    },
    bio: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: ''
    },
    websiteUrl: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null
    },
    completedProjectsCount: {
      type: Number,
      min: 0,
      default: 0
    },
    ratingAverage: {
      type: Number,
      min: 0,
      max: 5,
      default: 0
    },
    ratingCount: {
      type: Number,
      min: 0,
      default: 0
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
    collection: 'client_profiles'
  }
);

clientProfileSchema.index({ userId: 1 }, { unique: true });
clientProfileSchema.index({ countryCode: 1, isDeleted: 1 });

export const ClientProfile = mongoose.model('ClientProfile', clientProfileSchema);

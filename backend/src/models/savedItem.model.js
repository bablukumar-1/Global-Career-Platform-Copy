import mongoose from 'mongoose';

export const SAVED_ITEM_TYPES = Object.freeze(['JOB', 'GOV_POST', 'FREELANCE_PROJECT', 'BLOG_POST']);
export const SAVED_ITEM_MODELS = Object.freeze(['Job', 'GovernmentPost', 'FreelanceProject', 'BlogPost']);
export const SAVED_ITEM_PORTALS = Object.freeze(['PRIVATE', 'GOV', 'FREELANCE', 'BLOG']);

const savedItemSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    itemType: {
      type: String,
      enum: SAVED_ITEM_TYPES,
      required: true
    },
    itemId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      refPath: 'itemModel'
    },
    itemModel: {
      type: String,
      enum: SAVED_ITEM_MODELS,
      required: true
    },
    portalCode: {
      type: String,
      enum: SAVED_ITEM_PORTALS,
      required: true
    },
    savedAt: {
      type: Date,
      default: Date.now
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
    versionKey: '__v'
  }
);

savedItemSchema.index({ userId: 1, itemType: 1, itemId: 1 }, { unique: true });
savedItemSchema.index({ userId: 1, isDeleted: 1, itemType: 1, savedAt: -1 });

export const SavedItem = mongoose.model('SavedItem', savedItemSchema);

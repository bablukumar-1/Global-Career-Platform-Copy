import mongoose from 'mongoose';

export const OWNER_NOTIFICATION_ACTOR_ROLES = Object.freeze(['ADMIN', 'EMPLOYER']);
export const OWNER_NOTIFICATION_PORTALS = Object.freeze([
  'GOV',
  'PRIVATE',
  'ALERTS',
  'LOCATIONS',
  'TAXONOMY',
  'USERS',
  'SYSTEM'
]);

const ownerNotificationSchema = new mongoose.Schema(
  {
    auditLogId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AuditLog',
      required: true
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    actorName: {
      type: String,
      trim: true,
      maxlength: 120,
      default: 'System Actor'
    },
    actorRole: {
      type: String,
      enum: OWNER_NOTIFICATION_ACTOR_ROLES,
      required: true
    },
    action: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80
    },
    portalCode: {
      type: String,
      enum: OWNER_NOTIFICATION_PORTALS,
      required: true
    },
    countryCode: {
      type: String,
      uppercase: true,
      trim: true,
      match: /^[A-Z]{2}$/,
      default: null
    },
    resourceType: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60
    },
    resourceId: {
      type: String,
      default: null,
      maxlength: 120
    },
    resourceTitle: {
      type: String,
      trim: true,
      maxlength: 220,
      default: null
    },
    targetRoute: {
      type: String,
      trim: true,
      maxlength: 240,
      default: null
    },
    reason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null
    },
    beforeSnapshot: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    afterSnapshot: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    isRead: {
      type: Boolean,
      default: false
    },
    readAt: {
      type: Date,
      default: null
    },
    occurredAt: {
      type: Date,
      default: Date.now
    }
  },
  {
    timestamps: true,
    versionKey: '__v'
  }
);

ownerNotificationSchema.index({ auditLogId: 1 }, { unique: true });
ownerNotificationSchema.index({ isRead: 1, occurredAt: -1 });
ownerNotificationSchema.index({ actorRole: 1, portalCode: 1, countryCode: 1, occurredAt: -1 });
ownerNotificationSchema.index({ action: 1, occurredAt: -1 });

export const OwnerNotification = mongoose.model('OwnerNotification', ownerNotificationSchema);

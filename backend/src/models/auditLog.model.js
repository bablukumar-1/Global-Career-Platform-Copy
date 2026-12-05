import mongoose from 'mongoose';

const auditLogSchema = new mongoose.Schema(
  {
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    actorRole: {
      type: String,
      required: true,
      default: 'ANONYMOUS',
      maxlength: 40
    },
    action: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80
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
    status: {
      type: String,
      enum: ['SUCCESS', 'FAILURE'],
      default: 'SUCCESS'
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    },
    beforeSnapshot: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    afterSnapshot: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    ipAddress: {
      type: String,
      default: null,
      maxlength: 64
    },
    userAgent: {
      type: String,
      default: null,
      maxlength: 512
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
    strict: true
  }
);

auditLogSchema.index({ createdAt: -1, actorId: 1 });
auditLogSchema.index({ action: 1, createdAt: -1 });
auditLogSchema.index({ resourceType: 1, resourceId: 1, createdAt: -1 });

/**
 * Rejects any mutation or deletion attempt on AuditLog records at the Mongoose layer.
 * Note: Raw MongoDB driver access (e.g. `AuditLog.collection.*`) bypasses Mongoose middleware
 * and must be restricted in production via a dedicated MongoDB database role without
 * `update` or `remove` privileges on `audit_logs`.
 */
function rejectAuditMutation() {
  throw new Error('AuditLog records are immutable and cannot be modified or deleted');
}

// Reject saving modifications to an already-persisted AuditLog document
auditLogSchema.pre('save', function preventExistingAuditSave() {
  if (!this.isNew) {
    rejectAuditMutation();
  }
});

// Protect both document-level and query-level deleteOne calls
auditLogSchema.pre('deleteOne', { document: true, query: true }, rejectAuditMutation);

const IMMUTABLE_QUERY_OPERATIONS = [
  'updateOne',
  'updateMany',
  'replaceOne',
  'findOneAndUpdate',
  'findOneAndReplace',
  'deleteMany',
  'findOneAndDelete'
];

for (const op of IMMUTABLE_QUERY_OPERATIONS) {
  auditLogSchema.pre(op, rejectAuditMutation);
}

/**
 * Blocks any non-insert bulkWrite operations (updateOne, updateMany, replaceOne, deleteOne, deleteMany)
 * on the AuditLog Mongoose model.
 *
 * @param {Array<Record<string, unknown>>} ops
 * @param {...unknown} rest
 * @returns {Promise<unknown>}
 */
auditLogSchema.statics.bulkWrite = async function immutableBulkWrite(ops, ...rest) {
  if (!Array.isArray(ops) || ops.some((op) => !op || !op.insertOne || Object.keys(op).length !== 1)) {
    rejectAuditMutation();
  }
  return mongoose.Model.bulkWrite.call(this, ops, ...rest);
};

/**
 * Mongoose model for immutable security audit logs (`audit_logs` collection).
 */
export const AuditLog = mongoose.model('AuditLog', auditLogSchema);

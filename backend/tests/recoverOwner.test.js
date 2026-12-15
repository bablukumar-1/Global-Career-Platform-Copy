import assert from 'node:assert/strict';
import test, { after, before, beforeEach } from 'node:test';
import mongoose from 'mongoose';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/gljobfinder_recover_owner_test?replicaSet=rs0';
process.env.JWT_ACCESS_SECRET = 'test-secret-key-with-more-than-32-characters-0123456789';

const { recoverOwner } = await import('../src/scripts/recover-owner.js');
const { User } = await import('../src/models/user.model.js');
const { Session } = await import('../src/models/session.model.js');
const { PasswordResetToken } = await import('../src/models/passwordResetToken.model.js');
const { AuditLog } = await import('../src/models/auditLog.model.js');
const { hashPassword, verifyPassword } = await import('../src/modules/auth/auth.service.js');
const { ROLES } = await import('../src/modules/rbac/rbac.constants.js');

before(async () => {
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  await Promise.all([User.syncIndexes(), Session.syncIndexes(), PasswordResetToken.syncIndexes()]);
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Session.deleteMany({}),
    PasswordResetToken.deleteMany({})
  ]);
  await AuditLog.collection.deleteMany({});
  await User.syncIndexes();
});

after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.connection.close();
});

async function seedOwner(overrides = {}) {
  const initialHash = await hashPassword('OldOwnerPass!2026');
  return User.create({
    fullName: 'Platform Owner',
    email: 'owner@example.test',
    passwordHash: initialHash,
    roleCode: ROLES.OWNER,
    countryCode: 'IN',
    status: 'ACTIVE',
    isEmailVerified: true,
    failedLoginAttempts: 4,
    lockUntil: new Date(Date.now() + 10 * 60 * 1000),
    ...overrides
  });
}

test('recoverOwner blocks production execution by default', async () => {
  await seedOwner();
  await assert.rejects(
    () =>
      recoverOwner({
        newPassword: 'NewOwnerPass!2026',
        confirmPassword: 'NewOwnerPass!2026',
        confirmed: true,
        allowOwnerRecovery: 'true',
        nodeEnv: 'production'
      }),
    /blocked in production/
  );
});

test('recoverOwner requires ALLOW_OWNER_RECOVERY=true guard', async () => {
  await seedOwner();
  await assert.rejects(
    () =>
      recoverOwner({
        newPassword: 'NewOwnerPass!2026',
        confirmPassword: 'NewOwnerPass!2026',
        confirmed: true,
        allowOwnerRecovery: 'false',
        nodeEnv: 'test'
      }),
    /ALLOW_OWNER_RECOVERY=true/
  );
});

test('recoverOwner fails cleanly when no active OWNER exists', async () => {
  await assert.rejects(
    () =>
      recoverOwner({
        newPassword: 'NewOwnerPass!2026',
        confirmPassword: 'NewOwnerPass!2026',
        confirmed: true,
        allowOwnerRecovery: 'true',
        nodeEnv: 'test'
      }),
    /No active OWNER account found/
  );
});

test('recoverOwner aborts if duplicate active OWNER accounts exist', async () => {
  await User.collection.dropIndex('unique_active_owner').catch(() => {});
  const pwHash = await hashPassword('OldOwnerPass!2026');
  await User.collection.insertMany([
    {
      fullName: 'Owner One',
      email: 'owner1@example.test',
      passwordHash: pwHash,
      roleCode: ROLES.OWNER,
      status: 'ACTIVE',
      isDeleted: false
    },
    {
      fullName: 'Owner Two',
      email: 'owner2@example.test',
      passwordHash: pwHash,
      roleCode: ROLES.OWNER,
      status: 'ACTIVE',
      isDeleted: false
    }
  ]);

  await assert.rejects(
    () =>
      recoverOwner({
        newPassword: 'NewOwnerPass!2026',
        confirmPassword: 'NewOwnerPass!2026',
        confirmed: true,
        allowOwnerRecovery: 'true',
        nodeEnv: 'test'
      }),
    /Duplicate active OWNER accounts/
  );
});

test('recoverOwner cancels without modifying password or sessions when not confirmed', async () => {
  const owner = await seedOwner();
  await Session.create({
    userId: owner._id,
    tokenFamilyId: 'fam-1',
    refreshTokenHash: 'hash-1',
    expiresAt: new Date(Date.now() + 3600 * 1000)
  });

  const result = await recoverOwner({
    newPassword: 'NewOwnerPass!2026',
    confirmPassword: 'NewOwnerPass!2026',
    confirmed: 'no',
    allowOwnerRecovery: 'true',
    nodeEnv: 'test'
  });

  assert.equal(result.status, 'CANCELLED');
  const unchanged = await User.findById(owner._id).select('+passwordHash').lean();
  assert.equal(await verifyPassword(unchanged.passwordHash, 'OldOwnerPass!2026'), true);
  assert.equal(unchanged.failedLoginAttempts, 4);
  const activeSessions = await Session.countDocuments({ userId: owner._id, revokedAt: null });
  assert.equal(activeSessions, 1);
});

test('recoverOwner rejects invalid or mismatched password', async () => {
  await seedOwner();
  await assert.rejects(
    () =>
      recoverOwner({
        newPassword: 'weak',
        confirmPassword: 'weak',
        confirmed: true,
        allowOwnerRecovery: 'true',
        nodeEnv: 'test'
      }),
    /Invalid Owner password/
  );

  await assert.rejects(
    () =>
      recoverOwner({
        newPassword: 'NewOwnerPass!2026',
        confirmPassword: 'DifferentPass!2026',
        confirmed: true,
        allowOwnerRecovery: 'true',
        nodeEnv: 'test'
      }),
    /does not match/
  );
});

test('recoverOwner updates passwordHash, resets lockouts, revokes sessions, and writes AuditLog in transaction', async () => {
  const owner = await seedOwner();
  await Session.create([
    {
      userId: owner._id,
      tokenFamilyId: 'fam-1',
      refreshTokenHash: 'hash-1',
      expiresAt: new Date(Date.now() + 3600 * 1000)
    },
    {
      userId: owner._id,
      tokenFamilyId: 'fam-2',
      refreshTokenHash: 'hash-2',
      expiresAt: new Date(Date.now() + 3600 * 1000)
    }
  ]);
  await PasswordResetToken.create({
    userId: owner._id,
    tokenHash: 'reset-hash-1',
    expiresAt: new Date(Date.now() + 900 * 1000)
  });

  const newPlain = 'RecoveredOwner!Pass2026';
  const result = await recoverOwner({
    newPassword: newPlain,
    confirmPassword: newPlain,
    confirmed: 'yes',
    allowOwnerRecovery: 'true',
    nodeEnv: 'test'
  });

  assert.equal(result.status, 'RECOVERED');
  assert.equal(result.ownerId, owner._id.toString());
  assert.equal(result.email, 'owner@example.test');
  assert.equal(result.sessionsRevoked, 2);
  assert.equal('password' in result, false);
  assert.equal('passwordHash' in result, false);

  const updated = await User.findById(owner._id).select('+passwordHash').lean();
  assert.equal(await verifyPassword(updated.passwordHash, newPlain), true);
  assert.equal(await verifyPassword(updated.passwordHash, 'OldOwnerPass!2026'), false);
  assert.equal(updated.failedLoginAttempts, 0);
  assert.equal(updated.lockUntil, null);

  const remainingSessions = await Session.countDocuments({ userId: owner._id, revokedAt: null });
  assert.equal(remainingSessions, 0);

  const revokedSessions = await Session.countDocuments({
    userId: owner._id,
    revokedReason: 'OWNER_RECOVERY'
  });
  assert.equal(revokedSessions, 2);

  const pendingResetTokens = await PasswordResetToken.countDocuments({
    userId: owner._id,
    usedAt: null,
    invalidatedAt: null
  });
  assert.equal(pendingResetTokens, 0);

  const audit = await AuditLog.findOne({ action: 'OWNER_RECOVERY_COMPLETED' }).lean();
  assert.ok(audit);
  assert.equal(audit.resourceType, 'User');
  assert.equal(audit.resourceId, owner._id.toString());

  const ownerCount = await User.countDocuments({ roleCode: ROLES.OWNER, isDeleted: false });
  assert.equal(ownerCount, 1);
});

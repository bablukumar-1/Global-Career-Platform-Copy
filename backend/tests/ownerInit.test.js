import assert from 'node:assert/strict';
import test, { after, before, beforeEach } from 'node:test';
import mongoose from 'mongoose';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/gljobfinder_owner_init_test?replicaSet=rs0';
process.env.JWT_ACCESS_SECRET = 'test-secret-key-with-more-than-32-characters-0123456789';

const { bootstrapOwner } = await import('../src/scripts/bootstrap-owner.js');
const { verifyPassword } = await import('../src/modules/auth/auth.service.js');
const { User } = await import('../src/models/user.model.js');
const { Role } = await import('../src/models/role.model.js');
const { AuditLog } = await import('../src/models/auditLog.model.js');
const { ROLES } = await import('../src/modules/rbac/rbac.constants.js');

before(async () => {
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  await Promise.all([User.syncIndexes(), Role.syncIndexes()]);
});

beforeEach(async () => {
  await Promise.all([User.deleteMany({}), Role.deleteMany({})]);
  await AuditLog.collection.deleteMany({});
});

after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.connection.close();
});

test('bootstrapOwner rejects production environment', async () => {
  await assert.rejects(
    () =>
      bootstrapOwner({
        fullName: 'Test Owner',
        email: 'owner@example.test',
        password: 'StrongPassword!123',
        allowLocalOwnerInit: 'true',
        nodeEnv: 'production'
      }),
    /disabled when NODE_ENV=production/
  );
});

test('bootstrapOwner requires explicit ALLOW_LOCAL_OWNER_INIT=true flag', async () => {
  await assert.rejects(
    () =>
      bootstrapOwner({
        fullName: 'Test Owner',
        email: 'owner@example.test',
        password: 'StrongPassword!123',
        allowLocalOwnerInit: 'false',
        nodeEnv: 'development'
      }),
    /ALLOW_LOCAL_OWNER_INIT=true/
  );
});

test('bootstrapOwner validates email and password strength', async () => {
  await assert.rejects(
    () =>
      bootstrapOwner({
        fullName: 'Test Owner',
        email: 'not-an-email',
        password: 'weak',
        allowLocalOwnerInit: 'true',
        nodeEnv: 'test'
      }),
    /Invalid Owner bootstrap input/
  );
});

test('bootstrapOwner creates Owner with hashed password and AuditLog, and preserves existing Owner', async () => {
  const plainPassword = 'LocalOwner!Pass2026';
  const created = await bootstrapOwner({
    fullName: 'Local Platform Owner',
    email: 'local-owner@example.test',
    password: plainPassword,
    countryCode: 'IN',
    allowLocalOwnerInit: 'true',
    nodeEnv: 'test'
  });

  assert.equal(created.status, 'CREATED');
  assert.equal(created.email, 'local-owner@example.test');
  assert.equal('password' in created, false);
  assert.equal('passwordHash' in created, false);

  const stored = await User.findById(created.ownerId).select('+passwordHash').lean();
  assert.ok(stored);
  assert.equal(stored.roleCode, ROLES.OWNER);
  assert.equal(stored.countryCode, 'IN');
  assert.notEqual(stored.passwordHash, plainPassword);
  assert.equal(await verifyPassword(stored.passwordHash, plainPassword), true);

  const audit = await AuditLog.findOne({ action: 'OWNER_BOOTSTRAPPED' }).lean();
  assert.ok(audit);

  // Running again must preserve existing Owner without creating a duplicate or overwriting
  const second = await bootstrapOwner({
    fullName: 'Another Owner',
    email: 'other-owner@example.test',
    password: 'AnotherPassword!123',
    allowLocalOwnerInit: 'true',
    nodeEnv: 'test'
  });

  assert.equal(second.status, 'EXISTS');
  assert.equal(second.ownerId, created.ownerId);
  assert.equal(second.email, 'local-owner@example.test');

  const ownerCount = await User.countDocuments({ roleCode: ROLES.OWNER, isDeleted: false });
  assert.equal(ownerCount, 1);
});

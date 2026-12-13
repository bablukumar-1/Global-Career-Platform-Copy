import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/gljobfinder_phase7_4_test?replicaSet=rs0';
process.env.JWT_ACCESS_SECRET = 'test-secret-key-with-more-than-32-characters-0123456789';

const { createApp } = await import('../src/app.js');
const { AnalyticsEvent } = await import('../src/models/analyticsEvent.model.js');
const { BlogPost } = await import('../src/models/blogPost.model.js');
const { DailyAnalytics } = await import('../src/models/dailyAnalytics.model.js');
const { GovernmentPost } = await import('../src/models/governmentPost.model.js');
const { Job } = await import('../src/models/job.model.js');
const { User } = await import('../src/models/user.model.js');
const {
  decryptBackupBuffer,
  encryptBackupBuffer
} = await import('../src/modules/backup/backupCrypto.js');
const { hashPassword } = await import('../src/modules/auth/auth.service.js');
const { signAccessToken } = await import('../src/modules/auth/token.service.js');
const { ROLES } = await import('../src/modules/rbac/rbac.constants.js');

const TEST_DB_URI =
  process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/gljobfinder_phase7_4_test?replicaSet=rs0';

test('Phase 7.3 & 7.4: Security Headers, Cache Privacy, Health/Readiness, Index Plans & Encrypted Backup Drill', async (t) => {
  await mongoose.connect(TEST_DB_URI);
  await mongoose.connection.dropDatabase();

  t.after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  await Promise.all([
    GovernmentPost.init(),
    Job.init(),
    BlogPost.init(),
    AnalyticsEvent.init(),
    DailyAnalytics.init()
  ]);

  const app = createApp();
  const passwordHash = await hashPassword('OwnerPass123!');
  const user = await User.create({
    email: 'owner.p74@example.com',
    fullName: 'Owner P74',
    roleCode: ROLES.OWNER,
    passwordHash,
    status: 'ACTIVE'
  });
  const token = signAccessToken({ id: user._id.toString(), roleCode: user.roleCode });

  // 1. Health live/ready & Helmet CSP
  const liveRes = await request(app).get('/api/v1/health/live').expect(200);
  assert.equal(liveRes.body.data.status, 'live');
  assert.ok(liveRes.headers['content-security-policy']);
  assert.match(liveRes.headers['content-security-policy'], /default-src 'self'/);

  const readyRes = await request(app).get('/api/v1/health/ready').expect(200);
  assert.equal(readyRes.body.data.status, 'ready');

  // 2. Public cache vs private no-store privacy
  const anonLocations = await request(app).get('/api/v1/locations/countries').expect(200);
  assert.match(anonLocations.headers['cache-control'] || '', /public, max-age=120/);

  const authLocations = await request(app)
    .get('/api/v1/locations/countries')
    .set('Authorization', `Bearer ${token}`)
    .expect(200);
  assert.equal(authLocations.headers['cache-control'], 'private, no-store');

  const meRes = await request(app)
    .get('/api/v1/me')
    .set('Authorization', `Bearer ${token}`)
    .expect(200);
  assert.equal(meRes.headers['cache-control'], 'private, no-store');

  // 3. Encrypted backup round-trip & isolated temporary test restore verification (OD-53)
  const sampleBackup = JSON.stringify({
    exportedAt: new Date().toISOString(),
    records: [{ email: 'isolated.restore@example.com', roleCode: 'CANDIDATE' }]
  });
  const secret = 'phase7-zero-cost-backup-key-012345';
  const encrypted = encryptBackupBuffer(Buffer.from(sampleBackup, 'utf8'), secret);
  assert.notEqual(encrypted.toString('utf8'), sampleBackup);

  const decrypted = decryptBackupBuffer(encrypted, secret);
  const parsed = JSON.parse(decrypted.toString('utf8'));
  assert.equal(parsed.records[0].email, 'isolated.restore@example.com');

  // Isolated temporary restore database verification (never touches dev DB)
  const isolatedConn = await mongoose
    .createConnection('mongodb://127.0.0.1:27017/gljobfinder_phase7_restore_drill?replicaSet=rs0')
    .asPromise();
  try {
    await isolatedConn.dropDatabase();
    await isolatedConn.collection('restore_drill').insertMany(parsed.records);
    const restoredCount = await isolatedConn.collection('restore_drill').countDocuments();
    assert.equal(restoredCount, 1);
  } finally {
    await isolatedConn.dropDatabase();
    await isolatedConn.close();
  }

  // 4. MongoDB explain('executionStats') index verification (no COLLSCAN on indexed queries)
  const [govExplain, dailyExplain] = await Promise.all([
    GovernmentPost.find({ countryCode: 'IN', isDeleted: false, verificationStatus: 'PUBLISHED' })
      .explain('executionStats'),
    DailyAnalytics.find({ dateKey: '2026-12-13', portalCode: 'GOV', countryCode: 'IN' })
      .explain('executionStats')
  ]);
  assert.match(JSON.stringify(govExplain.queryPlanner.winningPlan), /IXSCAN/);
  assert.match(JSON.stringify(dailyExplain.queryPlanner.winningPlan), /IXSCAN/);
});

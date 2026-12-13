import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/gljobfinder_phase8_1_test?replicaSet=rs0';
process.env.JWT_ACCESS_SECRET = 'test-secret-key-with-more-than-32-characters-0123456789';

const { createApp } = await import('../src/app.js');
const { AlertDigestDelivery } = await import('../src/models/alertDigestDelivery.model.js');
const { AlertDigestLock } = await import('../src/models/alertDigestLock.model.js');
const { AlertSubscription } = await import('../src/models/alertSubscription.model.js');
const { GovernmentPost } = await import('../src/models/governmentPost.model.js');
const { Notification } = await import('../src/models/notification.model.js');
const { User } = await import('../src/models/user.model.js');
const {
  runScheduledAlertDigests,
  signDigestUnsubscribeToken
} = await import('../src/modules/alerts/alertDigest.service.js');
const { notifyMatchingSubscribers } = await import('../src/modules/alerts/alertMatcher.service.js');
const {
  clearTestEmailSink,
  deliverEmail,
  getTestEmailSink
} = await import('../src/modules/notifications/emailDelivery.service.js');
const { hashPassword } = await import('../src/modules/auth/auth.service.js');
const { signAccessToken } = await import('../src/modules/auth/token.service.js');
const { ROLES } = await import('../src/modules/rbac/rbac.constants.js');

const TEST_DB_URI =
  process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/gljobfinder_phase8_1_test?replicaSet=rs0';

test('Phase 8.1: Alert Matching, Optional SMTP, Scheduled Digests, Deduplication & Signed Unsubscribe', async (t) => {
  await mongoose.connect(TEST_DB_URI);
  await mongoose.connection.dropDatabase();

  t.after(async () => {
    delete process.env.TEST_SMTP_SIMULATE_CONFIGURED;
    clearTestEmailSink();
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  await Promise.all([
    AlertSubscription.init(),
    AlertDigestDelivery.init(),
    AlertDigestLock.init(),
    Notification.init(),
    GovernmentPost.init()
  ]);

  const app = createApp();
  const passwordHash = await hashPassword('UserPass123!');
  const [owner, candidate] = await User.create([
    {
      email: 'owner.p81@example.com',
      fullName: 'Owner P81',
      roleCode: ROLES.OWNER,
      passwordHash,
      status: 'ACTIVE'
    },
    {
      email: 'cand.p81@example.com',
      fullName: 'Candidate P81',
      roleCode: ROLES.CANDIDATE,
      passwordHash,
      status: 'ACTIVE',
      countryCode: 'IN'
    }
  ]);

  const candToken = signAccessToken({ id: candidate._id.toString(), roleCode: candidate.roleCode });

  // 1. Save preferences with explicit opt-in consent & DAILY digest
  const prefRes = await request(app)
    .put('/api/v1/alerts/preferences')
    .set('Authorization', `Bearer ${candToken}`)
    .send({
      countries: ['IN'],
      locationIds: [],
      postTypes: ['JOB'],
      portals: ['GOV'],
      keywords: 'UPSC',
      isActive: true,
      emailDigestConsent: true,
      digestFrequency: 'DAILY',
      digestTimezone: 'UTC',
      digestPreferredHour: 8
    })
    .expect(200);
  assert.equal(prefRes.body.data.preferences.emailDigestConsent, true);
  assert.equal(prefRes.body.data.preferences.digestFrequency, 'DAILY');

  // Seed published Gov post
  const post = await GovernmentPost.create({
    title: 'UPSC Engineering Recruitment 2026',
    slug: 'upsc-eng-2026',
    postType: 'JOB',
    countryCode: 'IN',
    summary: 'Official recruitment',
    departmentName: 'UPSC',
    sourceOrganization: 'UPSC',
    sourceUrl: 'https://upsc.gov.in',
    verificationStatus: 'PUBLISHED',
    publishedAt: new Date(),
    createdBy: owner._id
  });

  // 2. Event-driven in-app matching is idempotent
  const m1 = await notifyMatchingSubscribers({
    portalCode: 'GOV',
    targetType: 'GOV_POST',
    targetId: post._id,
    title: post.title,
    countryCode: 'IN',
    postType: 'JOB',
    actionRoute: `/gov/in/jobs/${post.slug}`
  });
  assert.equal(m1.inserted, 1);

  const m2 = await notifyMatchingSubscribers({
    portalCode: 'GOV',
    targetType: 'GOV_POST',
    targetId: post._id,
    title: post.title,
    countryCode: 'IN',
    postType: 'JOB',
    actionRoute: `/gov/in/jobs/${post.slug}`
  });
  assert.equal(m2.inserted, 0);

  // 3. Unconfigured SMTP skips digest safely
  delete process.env.TEST_SMTP_SIMULATE_CONFIGURED;
  const skippedDigest = await runScheduledAlertDigests({ forceIgnoreHour: true });
  assert.equal(skippedDigest.skipped, true);
  assert.equal(skippedDigest.reason, 'SMTP_UNCONFIGURED');

  // 4. Configured SMTP sends digest once and prevents duplicate sends on second run
  process.env.TEST_SMTP_SIMULATE_CONFIGURED = 'true';
  clearTestEmailSink();
  const d1 = await runScheduledAlertDigests({ forceIgnoreHour: true });
  assert.equal(d1.skipped, false);
  assert.equal(d1.sentCount, 1);
  assert.equal(getTestEmailSink().length, 1);
  assert.match(getTestEmailSink()[0].text, /unsubscribe\?token=/);

  const d2 = await runScheduledAlertDigests({ forceIgnoreHour: true });
  assert.equal(d2.sentCount, 0);
  assert.equal(getTestEmailSink().length, 1);

  // 5. Multi-process lock blocks concurrent digest run
  await AlertDigestLock.create({
    lockKey: 'alert_digest_scheduler_lock',
    ownerId: 'other-node',
    lockedUntil: new Date(Date.now() + 60000)
  });
  const lockedRun = await runScheduledAlertDigests({ forceIgnoreHour: true });
  assert.equal(lockedRun.skipped, true);
  assert.equal(lockedRun.reason, 'LOCKED_BY_OTHER_PROCESS');
  await AlertDigestLock.deleteMany({});

  // 6. Signed HMAC one-click unsubscribe disables digest but never blocks SECURITY emails
  const unsubToken = signDigestUnsubscribeToken(candidate._id.toString());
  const unsubRes = await request(app)
    .get(`/api/v1/alerts/digest/unsubscribe?token=${encodeURIComponent(unsubToken)}`)
    .expect(200);
  assert.equal(unsubRes.body.data.unsubscribed, true);

  const subAfter = await AlertSubscription.findOne({ userId: candidate._id }).lean();
  assert.equal(subAfter.emailDigestConsent, false);
  assert.equal(subAfter.digestFrequency, 'OFF');

  const blockedDigest = await deliverEmail({
    to: candidate.email,
    subject: 'Digest',
    text: 'Body',
    category: 'DIGEST',
    hasDigestConsent: subAfter.emailDigestConsent
  });
  assert.equal(blockedDigest.delivered, false);
  assert.equal(blockedDigest.mode, 'no-consent');

  const securityEmail = await deliverEmail({
    to: candidate.email,
    subject: 'Password Reset',
    text: 'Security reset link',
    category: 'SECURITY'
  });
  assert.equal(securityEmail.delivered, true);
});

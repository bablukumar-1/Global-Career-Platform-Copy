import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/gljobfinder_phase6_1_test?replicaSet=rs0';
process.env.JWT_ACCESS_SECRET = 'test-secret-key-with-more-than-32-characters-0123456789';

const { createApp } = await import('../src/app.js');
const { AnalyticsEvent } = await import('../src/models/analyticsEvent.model.js');
const { AnalyticsRollupLock } = await import('../src/models/analyticsRollupLock.model.js');
const { DailyAnalytics } = await import('../src/models/dailyAnalytics.model.js');
const { User } = await import('../src/models/user.model.js');
const { toUtcDateKey } = await import('../src/modules/analytics/analyticsPrivacy.js');
const { rollupAnalyticsForDate } = await import('../src/modules/analytics/analyticsRollup.service.js');
const { hashPassword } = await import('../src/modules/auth/auth.service.js');
const { signAccessToken } = await import('../src/modules/auth/token.service.js');
const { ROLES } = await import('../src/modules/rbac/rbac.constants.js');

const TEST_DB_URI =
  process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/gljobfinder_phase6_1_test?replicaSet=rs0';

test('Phase 6.1: Event Ingestion, DNT/Bot/OD-21/OD-13 Safeguards & Idempotent Rollup', async (t) => {
  await mongoose.connect(TEST_DB_URI);
  await mongoose.connection.dropDatabase();

  t.after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  await Promise.all([
    AnalyticsEvent.init(),
    DailyAnalytics.init(),
    AnalyticsRollupLock.init()
  ]);

  const app = createApp();
  const passwordHash = await hashPassword('OwnerPass123!');
  const owner = await User.create({
    email: 'owner.p61@example.com',
    fullName: 'Owner P61',
    roleCode: ROLES.OWNER,
    passwordHash,
    status: 'ACTIVE'
  });
  const ownerToken = signAccessToken({ id: owner._id.toString(), roleCode: owner.roleCode });

  // 1. DNT: 1 must drop event and persist nothing
  const dntRes = await request(app)
    .post('/api/v1/analytics/events')
    .set('User-Agent', 'Mozilla/5.0')
    .set('DNT', '1')
    .send({
      eventType: 'PAGE_VIEW',
      portalCode: 'GOV',
      activeSiteCountry: 'IN',
      visitorId: 'visitor_dnt_001',
      sessionId: 'session_dnt_001',
      routePath: '/gov'
    });
  assert.equal(dntRes.status, 202);
  assert.equal(dntRes.body.data.accepted, 0);
  assert.equal(dntRes.body.data.reason, 'DNT_ENABLED');

  // 2. Bot User-Agent must be filtered
  const botRes = await request(app)
    .post('/api/v1/analytics/events')
    .set('User-Agent', 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)')
    .send({
      eventType: 'PAGE_VIEW',
      portalCode: 'GOV',
      activeSiteCountry: 'IN',
      visitorId: 'visitor_bot_001',
      sessionId: 'session_bot_001',
      routePath: '/gov'
    });
  assert.equal(botRes.status, 202);
  assert.equal(botRes.body.data.accepted, 0);
  assert.equal(botRes.body.data.reason, 'BOT_FILTERED');

  // 3. Untrusted direct client-supplied cf-ipcountry must be ignored (OD-21)
  const untrustedRes = await request(app)
    .post('/api/v1/analytics/events')
    .set('User-Agent', 'Mozilla/5.0')
    .set('CF-IPCountry', 'DE')
    .send({
      eventType: 'PAGE_VIEW',
      portalCode: 'GOV',
      activeSiteCountry: 'IN',
      visitorId: 'visitor_real_001',
      sessionId: 'session_real_001',
      isNewVisitor: true,
      routePath: '/gov/jobs?token=secret123',
      referrer: 'https://www.google.com/search?q=gov+jobs'
    });
  assert.equal(untrustedRes.status, 202);
  assert.equal(untrustedRes.body.data.accepted, 1);

  const storedUntrusted = await AnalyticsEvent.findOne({ visitorId: 'visitor_real_001' }).lean();
  assert.equal(storedUntrusted.countryCode, 'IN'); // Fallback used, not spoofed 'DE'
  assert.equal(storedUntrusted.routePath, '/gov/jobs'); // Query stripped
  assert.equal(storedUntrusted.trafficSource, 'organic_search');
  assert.equal(storedUntrusted.referrerDomain, 'google.com');

  // 4. Trusted proxy header is respected when trust proxy is enabled (OD-21)
  app.set('trust proxy', true);
  const trustedRes = await request(app)
    .post('/api/v1/analytics/events')
    .set('User-Agent', 'Mozilla/5.0')
    .set('CF-IPCountry', 'AE')
    .send({
      events: [
        {
          eventType: 'PAGE_VIEW',
          portalCode: 'GOV',
          activeSiteCountry: 'IN',
          visitorId: 'visitor_real_001',
          sessionId: 'session_real_001',
          isNewVisitor: true,
          routePath: '/gov/results'
        },
        {
          eventType: 'PAGE_VIEW',
          portalCode: 'GOV',
          activeSiteCountry: 'IN',
          visitorId: 'visitor_real_002',
          sessionId: 'session_real_002',
          isNewVisitor: false,
          routePath: '/gov'
        },
        {
          eventType: 'SEARCH',
          portalCode: 'GOV',
          activeSiteCountry: 'IN',
          visitorId: 'visitor_real_002',
          sessionId: 'session_real_002',
          searchKeyword: 'upsc user@example.com +919876543210',
          searchResultsCount: 0
        }
      ]
    });
  assert.equal(trustedRes.status, 202);
  assert.equal(trustedRes.body.data.accepted, 3);

  const searchDoc = await AnalyticsEvent.findOne({ eventType: 'SEARCH' }).lean();
  assert.equal(searchDoc.countryCode, 'AE');
  assert.equal(searchDoc.searchKeyword, 'upsc'); // Email & phone scrubbed

  // 5. OD-13: Disable BLOG portal -> BLOG event dropped
  await request(app)
    .patch('/api/v1/owner/portals/BLOG/status')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ enabled: false, reason: 'Phase 6 test maintenance' })
    .expect(200);

  const disabledPortalRes = await request(app)
    .post('/api/v1/analytics/events')
    .set('User-Agent', 'Mozilla/5.0')
    .set('CF-IPCountry', 'IN')
    .send({
      eventType: 'PAGE_VIEW',
      portalCode: 'BLOG',
      visitorId: 'visitor_blog_001',
      sessionId: 'session_blog_001',
      routePath: '/blog'
    });
  assert.equal(disabledPortalRes.status, 202);
  assert.equal(disabledPortalRes.body.data.accepted, 0);
  assert.equal(disabledPortalRes.body.data.dropped, 1);

  // 6. Idempotent rollup: pageViews never inflate uniqueVisitorsCount
  const todayKey = toUtcDateKey(new Date());
  const r1 = await rollupAnalyticsForDate(todayKey);
  assert.equal(r1.skipped, false);
  const r2 = await rollupAnalyticsForDate(todayKey);
  assert.equal(r2.skipped, false);

  const aeGovRollup = await DailyAnalytics.findOne({
    dateKey: todayKey,
    portalCode: 'GOV',
    countryCode: 'AE'
  }).lean();
  assert.equal(aeGovRollup.pageViews, 2);
  assert.equal(aeGovRollup.uniqueVisitorsCount, 2);
  assert.equal(aeGovRollup.sessionsCount, 2);
  assert.equal(aeGovRollup.searchCount, 1);
  assert.equal(aeGovRollup.topSearches[0].keyword, 'upsc');
  assert.equal(aeGovRollup.topSearches[0].zeroResultCount, 1);

  // 7. Concurrent lock blocks second process when active
  await AnalyticsRollupLock.create({
    lockKey: 'daily_analytics_rollup',
    ownerId: 'other-node-process',
    lockedUntil: new Date(Date.now() + 60000)
  });
  const lockedResult = await rollupAnalyticsForDate(todayKey);
  assert.equal(lockedResult.skipped, true);
});

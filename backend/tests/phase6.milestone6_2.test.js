import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/gljobfinder_phase6_2_test?replicaSet=rs0';
process.env.JWT_ACCESS_SECRET = 'test-secret-key-with-more-than-32-characters-0123456789';

const { createApp } = await import('../src/app.js');
const { AnalyticsEvent } = await import('../src/models/analyticsEvent.model.js');
const { AuditLog } = await import('../src/models/auditLog.model.js');
const { DailyAnalytics } = await import('../src/models/dailyAnalytics.model.js');
const { User } = await import('../src/models/user.model.js');
const { escapeCsvCell } = await import('../src/modules/analytics/analyticsExport.service.js');
const { toUtcDateKey } = await import('../src/modules/analytics/analyticsPrivacy.js');
const { hashPassword } = await import('../src/modules/auth/auth.service.js');
const { signAccessToken } = await import('../src/modules/auth/token.service.js');
const { ROLES } = await import('../src/modules/rbac/rbac.constants.js');

const TEST_DB_URI =
  process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/gljobfinder_phase6_2_test?replicaSet=rs0';

async function createUserAndToken(payload) {
  const passwordHash = await hashPassword('UserPass123!');
  const user = await User.create({ ...payload, passwordHash, status: 'ACTIVE' });
  return {
    token: signAccessToken({ id: user._id.toString(), roleCode: user.roleCode }),
    user
  };
}

test('Phase 6.2: Scoped Analytics Reporting, Strict Separation & OWNER-Only Export', async (t) => {
  await mongoose.connect(TEST_DB_URI);
  await mongoose.connection.dropDatabase();

  t.after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  await Promise.all([AnalyticsEvent.init(), DailyAnalytics.init(), AuditLog.init()]);
  const app = createApp();

  const { token: ownerToken } = await createUserAndToken({
    email: 'owner.p62@example.com',
    fullName: 'Owner P62',
    roleCode: ROLES.OWNER,
    countryCode: 'IN'
  });

  const { token: scopedAdminToken } = await createUserAndToken({
    email: 'admin.gov.in@example.com',
    fullName: 'Scoped Admin',
    roleCode: ROLES.ADMIN,
    delegatedPermissions: ['analytics:read'],
    delegatedScope: { portals: ['GOV'], countries: ['IN'] }
  });

  const { token: unpermittedAdminToken } = await createUserAndToken({
    email: 'admin.noperm@example.com',
    fullName: 'NoPerm Admin',
    roleCode: ROLES.ADMIN,
    delegatedPermissions: ['gov:read'],
    delegatedScope: { portals: ['GOV'], countries: ['IN'] }
  });

  const { token: candidateToken } = await createUserAndToken({
    email: 'cand.p62@example.com',
    fullName: 'Candidate P62',
    roleCode: ROLES.CANDIDATE,
    countryCode: 'US'
  });

  // Seed yesterday's DailyAnalytics for GOV/IN and PRIVATE/US
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const yesterdayKey = toUtcDateKey(yesterday);
  await DailyAnalytics.create([
    {
      dateKey: yesterdayKey,
      date: new Date(`${yesterdayKey}T00:00:00.000Z`),
      portalCode: 'GOV',
      countryCode: 'IN',
      pageViews: 10,
      uniqueVisitorsCount: 4,
      sessionsCount: 5,
      applyClicksCount: 2,
      searchCount: 1,
      topSearches: [{ keyword: 'ssc cgl', count: 1, zeroResultCount: 0 }]
    },
    {
      dateKey: yesterdayKey,
      date: new Date(`${yesterdayKey}T00:00:00.000Z`),
      portalCode: 'PRIVATE',
      countryCode: 'US',
      pageViews: 25,
      uniqueVisitorsCount: 12,
      sessionsCount: 14,
      applyClicksCount: 6,
      searchCount: 2,
      topSearches: [{ keyword: 'angular dev', count: 2, zeroResultCount: 1 }]
    }
  ]);

  // 1. Standard user & unpermitted Admin rejected with 403
  await request(app)
    .get('/api/v1/analytics/summary')
    .set('Authorization', `Bearer ${candidateToken}`)
    .expect(403);

  await request(app)
    .get('/api/v1/analytics/summary')
    .set('Authorization', `Bearer ${unpermittedAdminToken}`)
    .expect(403);

  // 2. Scoped Admin sees only GOV/IN (10 pageViews, 4 visitors), never PRIVATE/US
  const adminSummary = await request(app)
    .get('/api/v1/analytics/summary?preset=7d')
    .set('Authorization', `Bearer ${scopedAdminToken}`)
    .expect(200);
  assert.equal(adminSummary.body.data.kpis.pageViews.current, 10);
  assert.equal(adminSummary.body.data.kpis.uniqueVisitors.current, 4);

  // Scoped Admin requesting out-of-scope portal or country receives 403
  await request(app)
    .get('/api/v1/analytics/summary?portalCode=PRIVATE')
    .set('Authorization', `Bearer ${scopedAdminToken}`)
    .expect(403);
  await request(app)
    .get('/api/v1/analytics/summary?countryCode=US')
    .set('Authorization', `Bearer ${scopedAdminToken}`)
    .expect(403);
  await request(app)
    .get('/api/v1/analytics/portals/private-jobs')
    .set('Authorization', `Bearer ${scopedAdminToken}`)
    .expect(403);

  // Scoped Admin cannot export (OD-49 OWNER-only)
  await request(app)
    .get('/api/v1/analytics/export?format=csv')
    .set('Authorization', `Bearer ${scopedAdminToken}`)
    .expect(403);

  // 3. OWNER sees combined metrics and separate visitor vs registered countries
  const ownerCountries = await request(app)
    .get('/api/v1/analytics/countries?preset=7d')
    .set('Authorization', `Bearer ${ownerToken}`)
    .expect(200);
  assert.equal(ownerCountries.body.data.visitorCountries.length, 2);
  assert.ok(ownerCountries.body.data.registeredUserCountries.some((c) => c.countryCode === 'US'));

  // 4. OWNER CSV export works, logs AuditLog, and formula-injection escaping works
  assert.equal(escapeCsvCell('=CMD()'), "'=CMD()");
  assert.equal(escapeCsvCell('+1+1'), "'+1+1");
  assert.equal(escapeCsvCell('@SUM(A1)'), "'@SUM(A1)");

  const exportRes = await request(app)
    .get('/api/v1/analytics/export?preset=7d&format=csv')
    .set('Authorization', `Bearer ${ownerToken}`)
    .expect(200);
  assert.match(exportRes.headers['content-type'], /text\/csv/);
  assert.match(exportRes.text, /DAILY_TREND/);
  assert.match(exportRes.text, /VISITOR_COUNTRY/);
  assert.match(exportRes.text, /REGISTERED_USER_COUNTRY/);

  const auditEntry = await AuditLog.findOne({ action: 'ANALYTICS_EXPORTED' }).lean();
  assert.ok(auditEntry);
});

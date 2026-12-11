import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/gljobfinder_phase3_m35a3_test?replicaSet=rs0';
process.env.JWT_ACCESS_SECRET = 'test-secret-key-with-more-than-32-characters-0123456789';

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { AuditLog } = await import('../src/models/auditLog.model.js');
const { Employer } = await import('../src/models/employer.model.js');
const { GovernmentPost } = await import('../src/models/governmentPost.model.js');
const { Job } = await import('../src/models/job.model.js');
const { Setting } = await import('../src/models/setting.model.js');
const { User } = await import('../src/models/user.model.js');
const { hashPassword } = await import('../src/modules/auth/auth.service.js');
const { signAccessToken } = await import('../src/modules/auth/token.service.js');

const app = createApp({ rateLimitConfig: { loginMax: 100, authMax: 200 } });

test.before(async () => {
  await mongoose.connect(env.mongodbUri);
});

test.after(async () => {
  await mongoose.disconnect();
});

test.beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Employer.deleteMany({}),
    GovernmentPost.deleteMany({}),
    Job.deleteMany({}),
    Setting.deleteMany({}),
    AuditLog.collection.deleteMany({})
  ]);
});

test('Milestone 3.5A-3: Owner Portal Management, 503 PORTAL_DISABLED, ticker hiding, publish block, and restore', async () => {
  const passwordHash = await hashPassword('StrongPass123!');

  const [owner, admin, candidate, employerUser, freelancer] = await User.create([
    { email: 'owner-pm@test.com', passwordHash, fullName: 'Owner', roleCode: 'OWNER' },
    {
      email: 'admin-pm@test.com',
      passwordHash,
      fullName: 'Admin',
      roleCode: 'ADMIN',
      delegatedPermissions: ['gov:read', 'jobs:read'],
      delegatedScope: { portals: ['GOV', 'PRIVATE'], countries: ['IN'] }
    },
    { email: 'cand-pm@test.com', passwordHash, fullName: 'Candidate', roleCode: 'CANDIDATE' },
    { email: 'emp-pm@test.com', passwordHash, fullName: 'Employer', roleCode: 'EMPLOYER' },
    { email: 'free-pm@test.com', passwordHash, fullName: 'Freelancer', roleCode: 'FREELANCER' }
  ]);

  const ownerToken = signAccessToken({ id: owner._id.toString(), roleCode: 'OWNER' });
  const adminToken = signAccessToken({ id: admin._id.toString(), roleCode: 'ADMIN' });
  const candToken = signAccessToken({ id: candidate._id.toString(), roleCode: 'CANDIDATE' });
  const empToken = signAccessToken({ id: employerUser._id.toString(), roleCode: 'EMPLOYER' });
  const freeToken = signAccessToken({ id: freelancer._id.toString(), roleCode: 'FREELANCER' });

  // Seed published & verified records in GOV and PRIVATE
  const [publishedGov, verifiedGov] = await GovernmentPost.create([
    {
      postType: 'JOB',
      title: 'Published Gov Role',
      slug: 'published-gov-role',
      departmentName: 'Dept A',
      countryCode: 'IN',
      sourceOrganization: 'Gov Org',
      sourceUrl: 'https://gov.example.in/1',
      verificationStatus: 'PUBLISHED',
      publishedAt: new Date(),
      createdBy: owner._id
    },
    {
      postType: 'JOB',
      title: 'Verified Ready Gov Role',
      slug: 'verified-ready-gov-role',
      departmentName: 'Dept B',
      countryCode: 'IN',
      sourceOrganization: 'Gov Org',
      sourceUrl: 'https://gov.example.in/2',
      verificationStatus: 'VERIFIED',
      createdBy: owner._id
    }
  ]);

  const empDoc = await Employer.create({
    userId: employerUser._id,
    companyName: 'Acme Corp',
    slug: 'acme-pm',
    countryCode: 'IN'
  });

  const [publishedJob, approvedJob] = await Job.create([
    {
      title: 'Published Private Job',
      slug: 'published-private-job-pm',
      employerId: empDoc._id,
      companyName: 'Acme Corp',
      description: '<p>Published private job description.</p>',
      employmentType: 'FULL_TIME',
      workMode: 'REMOTE',
      countryCode: 'IN',
      applyMode: 'EXTERNAL',
      externalApplyUrl: 'https://acme.example.com/1',
      publicationStatus: 'PUBLISHED',
      verificationStatus: 'VERIFIED',
      publishedAt: new Date(),
      createdBy: employerUser._id
    },
    {
      title: 'Approved Ready Private Job',
      slug: 'approved-ready-private-job-pm',
      employerId: empDoc._id,
      companyName: 'Acme Corp',
      description: '<p>Approved private job description.</p>',
      employmentType: 'FULL_TIME',
      workMode: 'HYBRID',
      countryCode: 'IN',
      applyMode: 'EXTERNAL',
      externalApplyUrl: 'https://acme.example.com/2',
      publicationStatus: 'APPROVED',
      verificationStatus: 'VERIFIED',
      createdBy: employerUser._id
    }
  ]);

  // 1. Owner views all 5 portals
  const listRes = await request(app)
    .get('/api/v1/owner/portals')
    .set('Authorization', `Bearer ${ownerToken}`)
    .expect(200);
  assert.equal(listRes.body.data.items.length, 5);

  // 2. Non-OWNER roles receive 403
  for (const tok of [adminToken, candToken, empToken, freeToken]) {
    await request(app)
      .patch('/api/v1/owner/portals/GOV/status')
      .set('Authorization', `Bearer ${tok}`)
      .send({ enabled: false })
      .expect(403);
  }

  // 3. Invalid portal code rejected (400)
  await request(app)
    .patch('/api/v1/owner/portals/INVALID/status')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ enabled: false })
    .expect(400);

  // 4. Owner disables GOV portal
  const disableGov = await request(app)
    .patch('/api/v1/owner/portals/GOV/status')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ enabled: false, maintenanceMessage: 'Gov maintenance', reason: 'Planned maintenance' })
    .expect(200);
  assert.equal(disableGov.body.data.portal.enabled, false);

  // Public GOV API returns 503 PORTAL_DISABLED
  const govPublicBlocked = await request(app).get('/api/v1/gov/posts').expect(503);
  assert.equal(govPublicBlocked.body.error.code, 'PORTAL_DISABLED');

  // Ticker excludes GOV alerts but still includes PRIVATE alerts
  const tickerWhileGovDisabled = await request(app).get('/api/v1/alerts/ticker').expect(200);
  assert.ok(!tickerWhileGovDisabled.body.data.items.some((i) => i.portal === 'GOV'));
  assert.ok(tickerWhileGovDisabled.body.data.items.some((i) => i.portal === 'PRIVATE_JOBS'));

  // Publishing to GOV is blocked while disabled (503 PORTAL_DISABLED)
  const govPubBlocked = await request(app)
    .post(`/api/v1/gov/admin/posts/${verifiedGov._id}/status`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ action: 'PUBLISH' })
    .expect(503);
  assert.equal(govPubBlocked.body.error.code, 'PORTAL_DISABLED');

  // Existing GOV records remain accessible to Admin/Owner
  const adminGovList = await request(app)
    .get('/api/v1/gov/admin/posts')
    .set('Authorization', `Bearer ${adminToken}`)
    .expect(200);
  assert.equal(adminGovList.body.data.items.length, 2);

  // 5. Owner disables PRIVATE portal
  await request(app)
    .patch('/api/v1/owner/portals/PRIVATE/status')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ enabled: false, reason: 'Private maintenance' })
    .expect(200);

  const jobsPublicBlocked = await request(app).get('/api/v1/jobs').expect(503);
  assert.equal(jobsPublicBlocked.body.error.code, 'PORTAL_DISABLED');

  const jobPubBlocked = await request(app)
    .post(`/api/v1/jobs/admin/${approvedJob._id}/status`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ action: 'PUBLISH' })
    .expect(503);
  assert.equal(jobPubBlocked.body.error.code, 'PORTAL_DISABLED');

  // Admin still sees existing private jobs
  const adminJobsList = await request(app)
    .get('/api/v1/jobs/admin/list')
    .set('Authorization', `Bearer ${adminToken}`)
    .expect(200);
  assert.equal(adminJobsList.body.data.items.length, 2);

  // 6. Owner re-enables GOV & PRIVATE -> public access and ticker restored, data intact
  await request(app)
    .patch('/api/v1/owner/portals/GOV/status')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ enabled: true, reason: 'Maintenance complete' })
    .expect(200);
  await request(app)
    .patch('/api/v1/owner/portals/PRIVATE/status')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ enabled: true, reason: 'Maintenance complete' })
    .expect(200);

  const govRestored = await request(app).get('/api/v1/gov/posts').expect(200);
  assert.equal(govRestored.body.data.items.length, 1);
  assert.equal(govRestored.body.data.items[0]._id, publishedGov._id.toString());

  const jobsRestored = await request(app).get('/api/v1/jobs').expect(200);
  assert.equal(jobsRestored.body.data.items.length, 1);
  assert.equal(jobsRestored.body.data.items[0]._id, publishedJob._id.toString());

  // 7. Audit logs recorded PORTAL_DISABLED and PORTAL_ENABLED
  const detailRes = await request(app)
    .get('/api/v1/owner/portals/GOV')
    .set('Authorization', `Bearer ${ownerToken}`)
    .expect(200);
  const actions = detailRes.body.data.auditLogs.map((l) => l.action);
  assert.ok(actions.includes('PORTAL_DISABLED'));
  assert.ok(actions.includes('PORTAL_ENABLED'));
});

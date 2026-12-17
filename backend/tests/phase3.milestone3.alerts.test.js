import assert from 'node:assert/strict';
import test, { after, before, beforeEach } from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/gljobfinder_phase3_alerts_test?replicaSet=rs0';
process.env.JWT_ACCESS_SECRET = 'test-secret-key-with-more-than-32-characters-0123456789';

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { User } = await import('../src/models/user.model.js');
const { Session } = await import('../src/models/session.model.js');
const { Location } = await import('../src/models/location.model.js');
const { GovernmentPost } = await import('../src/models/governmentPost.model.js');
const { AlertSubscription } = await import('../src/models/alertSubscription.model.js');
const { AuditLog } = await import('../src/models/auditLog.model.js');
const { ROLES } = await import('../src/modules/rbac/rbac.constants.js');
const { hashPassword } = await import('../src/modules/auth/auth.service.js');

const app = createApp({ rateLimitConfig: { loginMax: 100, authMax: 200 } });

before(async () => {
  await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 5000 });
  await Promise.all([
    User.syncIndexes(),
    Location.syncIndexes(),
    GovernmentPost.syncIndexes(),
    AlertSubscription.syncIndexes()
  ]);
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Session.deleteMany({}),
    Location.deleteMany({}),
    GovernmentPost.deleteMany({}),
    AlertSubscription.deleteMany({})
  ]);
  await AuditLog.collection.deleteMany({});
});

after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.connection.close();
});

test('Ticker API: returns only PUBLISHED, active, non-expired listings with valid detail routes', async () => {
  const pwHash = await hashPassword('OwnerPass1234');
  const owner = await User.create({
    email: 'owner.alerts@example.com',
    passwordHash: pwHash,
    fullName: 'Owner Alerts',
    roleCode: ROLES.OWNER,
    isEmailVerified: true,
    status: 'ACTIVE'
  });

  // Create published active JOB, SCHOLARSHIP, and ADMISSION posts + ineligible posts
  await GovernmentPost.create([
    {
      postType: 'JOB',
      title: 'Published Active Post',
      slug: 'published-active-post',
      departmentName: 'UPSC',
      countryCode: 'IN',
      isNational: true,
      sourceOrganization: 'UPSC',
      sourceUrl: 'https://upsc.gov.in',
      verificationStatus: 'PUBLISHED',
      publishedAt: new Date(Date.now() - 1000),
      expiresAt: new Date(Date.now() + 7 * 86400000),
      createdBy: owner._id
    },
    {
      postType: 'SCHOLARSHIP',
      title: 'National Merit Scholarship 2026',
      slug: 'national-merit-scholarship-2026',
      departmentName: 'Ministry of Education',
      countryCode: 'IN',
      isNational: true,
      sourceOrganization: 'NSP',
      sourceUrl: 'https://scholarships.gov.in',
      verificationStatus: 'PUBLISHED',
      publishedAt: new Date(Date.now() - 2000),
      expiresAt: new Date(Date.now() + 7 * 86400000),
      createdBy: owner._id
    },
    {
      postType: 'ADMISSION',
      title: 'Central University Admissions 2026',
      slug: 'central-university-admissions-2026',
      departmentName: 'NTA',
      countryCode: 'IN',
      isNational: true,
      sourceOrganization: 'NTA',
      sourceUrl: 'https://nta.ac.in',
      verificationStatus: 'PUBLISHED',
      publishedAt: new Date(Date.now() - 3000),
      expiresAt: new Date(Date.now() + 7 * 86400000),
      createdBy: owner._id
    },
    {
      postType: 'RESULT',
      title: 'Verified Unpublished Post',
      slug: 'verified-unpublished',
      departmentName: 'SSC',
      countryCode: 'IN',
      sourceOrganization: 'SSC',
      sourceUrl: 'https://ssc.nic.in',
      verificationStatus: 'VERIFIED',
      createdBy: owner._id
    },
    {
      postType: 'JOB',
      title: 'Draft Post',
      slug: 'draft-post',
      departmentName: 'SSC',
      countryCode: 'IN',
      sourceOrganization: 'SSC',
      sourceUrl: 'https://ssc.nic.in',
      verificationStatus: 'DRAFT',
      createdBy: owner._id
    },
    {
      postType: 'JOB',
      title: 'Expired Published Post',
      slug: 'expired-published',
      departmentName: 'SSC',
      countryCode: 'IN',
      sourceOrganization: 'SSC',
      sourceUrl: 'https://ssc.nic.in',
      verificationStatus: 'PUBLISHED',
      publishedAt: new Date(Date.now() - 2 * 86400000),
      expiresAt: new Date(Date.now() - 86400000),
      createdBy: owner._id
    },
    {
      postType: 'JOB',
      title: 'Deleted Published Post',
      slug: 'deleted-published',
      departmentName: 'SSC',
      countryCode: 'IN',
      sourceOrganization: 'SSC',
      sourceUrl: 'https://ssc.nic.in',
      verificationStatus: 'PUBLISHED',
      isDeleted: true,
      createdBy: owner._id
    }
  ]);

  const res = await request(app).get('/api/v1/alerts/ticker');
  assert.equal(res.status, 200);
  assert.equal(res.body.data.items.length, 3);

  const [jobAlert, scholarshipAlert, admissionAlert] = res.body.data.items;
  assert.equal(jobAlert.portal, 'GOV');
  assert.equal(jobAlert.portalLabel, 'Gov Portal');
  assert.equal(jobAlert.portalRoute, '/gov/in');
  assert.equal(jobAlert.route, '/gov/in/jobs/published-active-post');

  assert.equal(scholarshipAlert.portal, 'SCHOLARSHIPS');
  assert.equal(scholarshipAlert.portalLabel, 'Scholarships');
  assert.equal(scholarshipAlert.portalRoute, '/gov/in/scholarships');
  assert.equal(scholarshipAlert.route, '/gov/in/scholarships/national-merit-scholarship-2026');

  assert.equal(admissionAlert.portal, 'ADMISSIONS');
  assert.equal(admissionAlert.portalLabel, 'Admissions');
  assert.equal(admissionAlert.portalRoute, '/gov/in/admissions');
  assert.equal(admissionAlert.route, '/gov/in/admissions/central-university-admissions-2026');
});

test('Alert Preferences API: auth required, user isolation, country/location validation, save, and status toggle', async () => {
  // Unauthenticated rejected
  const unauth = await request(app).get('/api/v1/alerts/preferences');
  assert.equal(unauth.status, 401);

  await request(app).post('/api/v1/auth/register').send({
    email: 'usera.alerts@example.com',
    password: 'Password123',
    fullName: 'User A',
    role: 'CANDIDATE'
  });
  const loginA = await request(app).post('/api/v1/auth/login').send({
    email: 'usera.alerts@example.com',
    password: 'Password123'
  });
  const tokenA = loginA.body.data.accessToken;

  await request(app).post('/api/v1/auth/register').send({
    email: 'userb.alerts@example.com',
    password: 'Password123',
    fullName: 'User B',
    role: 'CANDIDATE'
  });
  const loginB = await request(app).post('/api/v1/auth/login').send({
    email: 'userb.alerts@example.com',
    password: 'Password123'
  });
  const tokenB = loginB.body.data.accessToken;

  const locIn = await Location.create({
    countryCode: 'IN',
    levelKey: 'state',
    levelDepth: 1,
    name: 'Delhi',
    slug: 'delhi',
    parentId: null,
    ancestorIds: []
  });
  const locUs = await Location.create({
    countryCode: 'US',
    levelKey: 'state',
    levelDepth: 1,
    name: 'California',
    slug: 'california',
    parentId: null,
    ancestorIds: []
  });

  // Unconfigured country rejected
  const badCountry = await request(app)
    .put('/api/v1/alerts/preferences')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ countries: ['ZZ'], locationIds: [], postTypes: ['JOB'], qualifications: [] });
  assert.equal(badCountry.status, 400);
  assert.equal(badCountry.body.error.code, 'COUNTRY_NOT_CONFIGURED');

  // Location country mismatch rejected
  const mismatchLoc = await request(app)
    .put('/api/v1/alerts/preferences')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({
      countries: ['IN'],
      locationIds: [locUs._id.toString()],
      postTypes: ['JOB'],
      qualifications: []
    });
  assert.equal(mismatchLoc.status, 400);
  assert.equal(mismatchLoc.body.error.code, 'LOCATION_COUNTRY_MISMATCH');

  // Save valid preferences for User A
  const saveA = await request(app)
    .put('/api/v1/alerts/preferences')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({
      countries: ['IN'],
      locationIds: [locIn._id.toString()],
      postTypes: ['JOB', 'RESULT'],
      qualifications: ['Bachelor Degree'],
      keywords: 'UPSC',
      isActive: true
    });
  assert.equal(saveA.status, 200);
  assert.equal(saveA.body.data.preferences.countries[0], 'IN');
  assert.equal(saveA.body.data.preferences.isActive, true);

  // User B's GET preferences are isolated and do NOT see User A's preferences
  const getB = await request(app)
    .get('/api/v1/alerts/preferences')
    .set('Authorization', `Bearer ${tokenB}`);
  assert.equal(getB.status, 200);
  assert.deepEqual(getB.body.data.preferences.countries, []);
  assert.equal(getB.body.data.preferences.isActive, false);

  // Toggle status for User A
  const toggleA = await request(app)
    .patch('/api/v1/alerts/preferences/status')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ isActive: false });
  assert.equal(toggleA.status, 200);
  assert.equal(toggleA.body.data.preferences.isActive, false);

  // Repeated activate -> deactivate -> activate on User B (who had no subscription doc yet)
  const bAct1 = await request(app)
    .patch('/api/v1/alerts/preferences/status')
    .set('Authorization', `Bearer ${tokenB}`)
    .send({ isActive: true });
  assert.equal(bAct1.status, 200);
  assert.equal(bAct1.body.data.preferences.isActive, true);

  const bDeact = await request(app)
    .patch('/api/v1/alerts/preferences/status')
    .set('Authorization', `Bearer ${tokenB}`)
    .send({ isActive: false });
  assert.equal(bDeact.status, 200);
  assert.equal(bDeact.body.data.preferences.isActive, false);

  const bGet = await request(app)
    .get('/api/v1/alerts/preferences')
    .set('Authorization', `Bearer ${tokenB}`);
  assert.equal(bGet.status, 200);
  assert.equal(bGet.body.data.preferences.isActive, false);
});

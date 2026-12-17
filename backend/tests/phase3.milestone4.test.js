import assert from 'node:assert/strict';
import test, { after, before, beforeEach } from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/gljobfinder_phase3_m4_test?replicaSet=rs0';
process.env.JWT_ACCESS_SECRET = 'test-secret-key-with-more-than-32-characters-0123456789';

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { User } = await import('../src/models/user.model.js');
const { Session } = await import('../src/models/session.model.js');
const { Employer } = await import('../src/models/employer.model.js');
const { Job } = await import('../src/models/job.model.js');
const { Location } = await import('../src/models/location.model.js');
const { Category } = await import('../src/models/category.model.js');
const { Skill } = await import('../src/models/skill.model.js');
const { GovernmentPost } = await import('../src/models/governmentPost.model.js');
const { AuditLog } = await import('../src/models/auditLog.model.js');
const { hashPassword } = await import('../src/modules/auth/auth.service.js');
const { ROLES } = await import('../src/modules/rbac/rbac.constants.js');

const app = createApp({ rateLimitConfig: { loginMax: 100, authMax: 200 } });

before(async () => {
  await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 5000 });
  await Promise.all([
    User.syncIndexes(),
    Employer.syncIndexes(),
    Job.syncIndexes(),
    Location.syncIndexes(),
    Category.syncIndexes(),
    Skill.syncIndexes(),
    GovernmentPost.syncIndexes()
  ]);
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Session.deleteMany({}),
    Employer.deleteMany({}),
    Job.deleteMany({}),
    Location.deleteMany({}),
    Category.deleteMany({}),
    Skill.deleteMany({}),
    GovernmentPost.deleteMany({})
  ]);
  await AuditLog.collection.deleteMany({});
});

after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.connection.close();
});

test('Private Jobs: employer workflow, cross-employer isolation, RBAC, filters, detail, and multi-portal ticker', async () => {
  const pwHash = await hashPassword('OwnerPass1234');
  const owner = await User.create({
    email: 'owner.m4@example.com',
    passwordHash: pwHash,
    fullName: 'Owner M4',
    roleCode: ROLES.OWNER,
    isEmailVerified: true,
    status: 'ACTIVE'
  });

  const ownerLogin = await request(app).post('/api/v1/auth/login').send({
    email: 'owner.m4@example.com',
    password: 'OwnerPass1234'
  });
  const ownerToken = ownerLogin.body.data.accessToken;

  // Create scoped Private Jobs Admin (IN only)
  await request(app)
    .post('/api/v1/owner/admins')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({
      email: 'jobs.admin.in@example.com',
      fullName: 'IN Jobs Admin',
      password: 'AdminPass1234',
      permissions: ['jobs:read', 'jobs:moderate'],
      scope: { portals: ['PRIVATE'], countries: ['IN'] }
    });
  const adminLogin = await request(app).post('/api/v1/auth/login').send({
    email: 'jobs.admin.in@example.com',
    password: 'AdminPass1234'
  });
  const adminToken = adminLogin.body.data.accessToken;

  // Register Employer A, Employer B, and Candidate, then login manually
  await request(app).post('/api/v1/auth/register').send({
    email: 'empa@example.com',
    password: 'Password123',
    fullName: 'Employer A',
    role: 'EMPLOYER'
  });
  const empALogin = await request(app).post('/api/v1/auth/login').send({
    email: 'empa@example.com',
    password: 'Password123'
  });
  const empAToken = empALogin.body.data.accessToken;

  await request(app).post('/api/v1/auth/register').send({
    email: 'empb@example.com',
    password: 'Password123',
    fullName: 'Employer B',
    role: 'EMPLOYER'
  });
  const empBLogin = await request(app).post('/api/v1/auth/login').send({
    email: 'empb@example.com',
    password: 'Password123'
  });
  const empBToken = empBLogin.body.data.accessToken;

  await request(app).post('/api/v1/auth/register').send({
    email: 'cand@example.com',
    password: 'Password123',
    fullName: 'Candidate User',
    role: 'CANDIDATE'
  });
  const candLogin = await request(app).post('/api/v1/auth/login').send({
    email: 'cand@example.com',
    password: 'Password123'
  });
  const candToken = candLogin.body.data.accessToken;

  // Candidate cannot create employer profile (403)
  const candEmpRes = await request(app)
    .put('/api/v1/jobs/employer/profile')
    .set('Authorization', `Bearer ${candToken}`)
    .send({ companyName: 'Fake Co', countryCode: 'IN' });
  assert.equal(candEmpRes.status, 403);

  // Seed IN State -> City, Category, and Skill
  const state = await Location.create({
    countryCode: 'IN',
    levelKey: 'state',
    levelDepth: 1,
    name: 'Maharashtra',
    slug: 'maharashtra',
    parentId: null,
    ancestorIds: []
  });
  const city = await Location.create({
    countryCode: 'IN',
    levelKey: 'city',
    levelDepth: 2,
    name: 'Pune',
    slug: 'pune',
    parentId: state._id,
    ancestorIds: [state._id]
  });
  const category = await Category.create({
    name: 'Software Engineering',
    slug: 'software-engineering',
    portalScope: ['PRIVATE']
  });
  const skill = await Skill.create({
    name: 'Node.js',
    normalizedName: 'node.js',
    slug: 'node-js'
  });

  // Employer A creates company profile
  const profA = await request(app)
    .put('/api/v1/jobs/employer/profile')
    .set('Authorization', `Bearer ${empAToken}`)
    .send({
      companyName: 'Acme Tech India',
      countryCode: 'IN',
      locationId: city._id.toString(),
      website: 'https://acme.example.com'
    });
  assert.equal(profA.status, 200);

  // Employer B creates company profile
  await request(app)
    .put('/api/v1/jobs/employer/profile')
    .set('Authorization', `Bearer ${empBToken}`)
    .send({ companyName: 'Beta Corp', countryCode: 'IN' });

  // Invalid salary range / unsafe URL rejected (400)
  const badJob = await request(app)
    .post('/api/v1/jobs/employer/mine')
    .set('Authorization', `Bearer ${empAToken}`)
    .send({
      title: 'Invalid Job',
      description: 'This description has at least twenty characters.',
      employmentType: 'FULL_TIME',
      workMode: 'HYBRID',
      countryCode: 'IN',
      salaryMin: 100000,
      salaryMax: 50000,
      applyMode: 'EXTERNAL',
      externalApplyUrl: 'javascript:alert(1)'
    });
  assert.equal(badJob.status, 400);

  // Employer A submits DRAFT then PENDING_REVIEW job
  const draftRes = await request(app)
    .post('/api/v1/jobs/employer/mine')
    .set('Authorization', `Bearer ${empAToken}`)
    .send({
      title: 'Senior Backend Engineer',
      description: 'Build scalable Node.js and MongoDB REST APIs for global users.',
      employmentType: 'FULL_TIME',
      workMode: 'HYBRID',
      countryCode: 'IN',
      locationIds: [city._id.toString()],
      categoryId: category._id.toString(),
      skillIds: [skill._id.toString()],
      experienceMinYears: 3,
      experienceMaxYears: 6,
      salaryMin: 1200000,
      salaryMax: 1800000,
      salaryCurrency: 'INR',
      applyMode: 'EXTERNAL',
      externalApplyUrl: 'https://acme.example.com/careers/backend',
      expiresAt: new Date(Date.now() + 14 * 86400000).toISOString(),
      submitForReview: false
    });
  assert.equal(draftRes.status, 201);
  assert.equal(draftRes.body.data.job.publicationStatus, 'DRAFT');
  const jobId = draftRes.body.data.job._id;
  const jobSlug = draftRes.body.data.job.slug;

  // Cross-employer isolation: Employer B cannot edit or archive Employer A's job (403)
  const empBEdit = await request(app)
    .patch(`/api/v1/jobs/employer/mine/${jobId}`)
    .set('Authorization', `Bearer ${empBToken}`)
    .send({ title: 'Hijacked Title' });
  assert.equal(empBEdit.status, 403);

  const empBArchive = await request(app)
    .post(`/api/v1/jobs/employer/mine/${jobId}/archive`)
    .set('Authorization', `Bearer ${empBToken}`);
  assert.equal(empBArchive.status, 403);

  // Employer A submits for review
  const submitRes = await request(app)
    .patch(`/api/v1/jobs/employer/mine/${jobId}`)
    .set('Authorization', `Bearer ${empAToken}`)
    .send({ submitForReview: true, version: 0 });
  assert.equal(submitRes.status, 200);
  assert.equal(submitRes.body.data.job.publicationStatus, 'PENDING_REVIEW');

  // Public listing & ticker do NOT expose unpublished job
  const publicBefore = await request(app).get('/api/v1/jobs');
  assert.equal(publicBefore.status, 200);
  assert.equal(publicBefore.body.data.items.length, 0);

  // Scoped Admin verifies source and approves
  const verifyRes = await request(app)
    .post(`/api/v1/jobs/admin/${jobId}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ action: 'VERIFY_SOURCE' });
  assert.equal(verifyRes.status, 200);
  assert.equal(verifyRes.body.data.job.verificationStatus, 'VERIFIED');

  const approveRes = await request(app)
    .post(`/api/v1/jobs/admin/${jobId}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ action: 'APPROVE' });
  assert.equal(approveRes.status, 200);
  assert.equal(approveRes.body.data.job.publicationStatus, 'APPROVED');

  // Admin cannot publish (403 OWNER_PUBLISH_ONLY)
  const adminPublish = await request(app)
    .post(`/api/v1/jobs/admin/${jobId}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ action: 'PUBLISH' });
  assert.equal(adminPublish.status, 403);

  // Owner publishes
  const ownerPublish = await request(app)
    .post(`/api/v1/jobs/admin/${jobId}/status`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ action: 'PUBLISH' });
  assert.equal(ownerPublish.status, 200);
  assert.equal(ownerPublish.body.data.job.publicationStatus, 'PUBLISHED');

  // Public filter query (parent State locationId subtree + skill + workMode + salaryMin)
  const filteredRes = await request(app).get(
    `/api/v1/jobs?countryCode=IN&locationId=${state._id.toString()}&skillIds=${skill._id.toString()}&workMode=HYBRID&salaryMin=1000000`
  );
  assert.equal(filteredRes.status, 200);
  assert.equal(filteredRes.body.data.items.length, 1);

  // Public detail & apply-click counter
  const detailRes = await request(app).get(`/api/v1/jobs/detail/${jobSlug}`);
  assert.equal(detailRes.status, 200);
  assert.equal(detailRes.body.data.job.title, 'Senior Backend Engineer');

  const clickRes = await request(app).post(`/api/v1/jobs/detail/${jobSlug}/apply-click`);
  assert.equal(clickRes.status, 200);
  assert.equal(clickRes.body.data.applyClickCount, 1);

  // Multi-portal Alert Ticker includes both Government & Private Job alerts
  await GovernmentPost.create({
    postType: 'JOB',
    title: 'Gov Civil Services 2026',
    slug: 'gov-civil-services-2026',
    departmentName: 'UPSC',
    countryCode: 'IN',
    isNational: true,
    sourceOrganization: 'UPSC',
    sourceUrl: 'https://upsc.gov.in',
    verificationStatus: 'PUBLISHED',
    publishedAt: new Date(Date.now() - 5000),
    createdBy: owner._id
  });

  const tickerRes = await request(app).get('/api/v1/alerts/ticker');
  assert.equal(tickerRes.status, 200);
  const privAlert = tickerRes.body.data.items.find((i) => i.portal === 'PRIVATE_JOBS');
  const govAlert = tickerRes.body.data.items.find((i) => i.portal === 'GOV');
  assert.ok(privAlert);
  assert.equal(privAlert.portalLabel, 'Private Jobs');
  assert.equal(privAlert.portalRoute, '/jobs');
  assert.equal(privAlert.route, `/jobs/detail/${jobSlug}`);
  assert.ok(govAlert);
  assert.equal(govAlert.route, '/gov/in/jobs/gov-civil-services-2026');

  // Audit logs captured
  const auditCount = await AuditLog.countDocuments({ resourceType: 'Job' });
  assert.ok(auditCount >= 5);
});

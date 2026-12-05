import assert from 'node:assert/strict';
import test, { after, before, beforeEach } from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/gljobfinder_phase3_m3_test?replicaSet=rs0';
process.env.JWT_ACCESS_SECRET = 'test-secret-key-with-more-than-32-characters-0123456789';

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { User } = await import('../src/models/user.model.js');
const { Session } = await import('../src/models/session.model.js');
const { Location } = await import('../src/models/location.model.js');
const { GovernmentPost } = await import('../src/models/governmentPost.model.js');
const { AuditLog } = await import('../src/models/auditLog.model.js');
const { hashPassword } = await import('../src/modules/auth/auth.service.js');
const { ROLES } = await import('../src/modules/rbac/rbac.constants.js');

const app = createApp({ rateLimitConfig: { loginMax: 100, authMax: 200 } });

async function setupUsers() {
  const pwHash = await hashPassword('OwnerPass1234');
  await User.create({
    email: 'owner.m3@example.com',
    passwordHash: pwHash,
    fullName: 'Owner M3',
    roleCode: ROLES.OWNER,
    isEmailVerified: true,
    status: 'ACTIVE'
  });

  const ownerLogin = await request(app).post('/api/v1/auth/login').send({
    email: 'owner.m3@example.com',
    password: 'OwnerPass1234'
  });
  const ownerToken = ownerLogin.body.data.accessToken;

  await request(app)
    .post('/api/v1/owner/admins')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({
      email: 'gov.admin.in@example.com',
      fullName: 'IN Gov Admin',
      password: 'AdminPass1234',
      permissions: ['gov:read', 'gov:write', 'gov:verify'],
      scope: { portals: ['GOV'], countries: ['IN'] }
    });

  const adminLogin = await request(app).post('/api/v1/auth/login').send({
    email: 'gov.admin.in@example.com',
    password: 'AdminPass1234'
  });
  const adminToken = adminLogin.body.data.accessToken;

  return { ownerToken, adminToken };
}

before(async () => {
  await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 5000 });
  await Promise.all([User.syncIndexes(), Location.syncIndexes(), GovernmentPost.syncIndexes()]);
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Session.deleteMany({}),
    Location.deleteMany({}),
    GovernmentPost.deleteMany({})
  ]);
  await AuditLog.collection.deleteMany({});
});

after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.connection.close();
});

test('Gov Portal: verification workflow, Owner-only publish, expired block, country scope, and subtree location filter', async () => {
  const { ownerToken, adminToken } = await setupUsers();

  // Seed IN State -> District hierarchy
  const state = await Location.create({
    countryCode: 'IN',
    levelKey: 'state',
    levelDepth: 1,
    name: 'Karnataka',
    slug: 'karnataka',
    parentId: null,
    ancestorIds: []
  });
  const district = await Location.create({
    countryCode: 'IN',
    levelKey: 'district',
    levelDepth: 2,
    name: 'Bengaluru Urban',
    slug: 'bengaluru-urban',
    parentId: state._id,
    ancestorIds: [state._id]
  });

  // Reject unsafe javascript: URL
  const badUrlRes = await request(app)
    .post('/api/v1/gov/admin/posts')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      postType: 'JOB',
      title: 'Unsafe Link Test',
      departmentName: 'Test Dept',
      countryCode: 'IN',
      sourceOrganization: 'Official Portal',
      sourceUrl: 'javascript:alert(1)'
    });
  assert.equal(badUrlRes.status, 400);

  // Scoped Admin cannot create post in US (403)
  const wrongCountryRes = await request(app)
    .post('/api/v1/gov/admin/posts')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      postType: 'JOB',
      title: 'US Federal Analyst',
      departmentName: 'OPM',
      countryCode: 'US',
      sourceOrganization: 'USAJOBS',
      sourceUrl: 'https://www.usajobs.gov'
    });
  assert.equal(wrongCountryRes.status, 403);

  // Scoped Admin creates IN post in PENDING_VERIFICATION
  const createRes = await request(app)
    .post('/api/v1/gov/admin/posts')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      postType: 'JOB',
      title: 'Karnataka Civil Services 2026',
      departmentName: 'KPSC',
      countryCode: 'IN',
      locationIds: [district._id.toString()],
      qualification: 'Bachelor Degree',
      lastDate: new Date(Date.now() + 7 * 86400000).toISOString(),
      expiresAt: new Date(Date.now() + 14 * 86400000).toISOString(),
      sourceOrganization: 'Karnataka Public Service Commission',
      sourceUrl: 'https://kpsc.kar.nic.in',
      submitForVerification: true
    });
  assert.equal(createRes.status, 201);
  assert.equal(createRes.body.data.post.verificationStatus, 'PENDING_VERIFICATION');
  const postId = createRes.body.data.post._id;

  // Public endpoint does NOT return unverified/unpublished posts
  const publicBefore = await request(app).get('/api/v1/gov/posts?countryCode=IN');
  assert.equal(publicBefore.status, 200);
  assert.equal(publicBefore.body.data.items.length, 0);

  // Admin verifies the post
  const verifyRes = await request(app)
    .post(`/api/v1/gov/admin/posts/${postId}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ action: 'VERIFY', note: 'Checked official KPSC notification' });
  assert.equal(verifyRes.status, 200);
  assert.equal(verifyRes.body.data.post.verificationStatus, 'VERIFIED');
  assert.ok(verifyRes.body.data.post.verifiedAt);

  // Admin CANNOT publish (Owner has final publishing authority -> 403)
  const adminPublishRes = await request(app)
    .post(`/api/v1/gov/admin/posts/${postId}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ action: 'PUBLISH' });
  assert.equal(adminPublishRes.status, 403);
  assert.equal(adminPublishRes.body.error.code, 'OWNER_PUBLISH_ONLY');

  // Owner publishes the verified post
  const ownerPublishRes = await request(app)
    .post(`/api/v1/gov/admin/posts/${postId}/status`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ action: 'PUBLISH' });
  assert.equal(ownerPublishRes.status, 200);
  assert.equal(ownerPublishRes.body.data.post.verificationStatus, 'PUBLISHED');

  // Public list filtered by parent State ID returns child District post via ancestorIds
  const publicAfter = await request(app).get(
    `/api/v1/gov/posts?countryCode=IN&locationId=${state._id.toString()}`
  );
  assert.equal(publicAfter.status, 200);
  assert.equal(publicAfter.body.data.items.length, 1);

  // Public detail endpoint
  const detailRes = await request(app).get(
    `/api/v1/gov/posts/IN/JOB/${createRes.body.data.post.slug}`
  );
  assert.equal(detailRes.status, 200);
  assert.equal(detailRes.body.data.post.sourceOrganization, 'Karnataka Public Service Commission');

  // Owner cannot publish an already expired listing (400)
  const expiredCreate = await request(app)
    .post('/api/v1/gov/admin/posts')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({
      postType: 'RESULT',
      title: 'Expired Exam Result',
      departmentName: 'Board',
      countryCode: 'IN',
      expiresAt: new Date(Date.now() - 86400000).toISOString(),
      sourceOrganization: 'Board',
      sourceUrl: 'https://example.gov.in',
      submitForVerification: true
    });
  const expId = expiredCreate.body.data.post._id;
  await request(app)
    .post(`/api/v1/gov/admin/posts/${expId}/status`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ action: 'VERIFY' });

  const expPublish = await request(app)
    .post(`/api/v1/gov/admin/posts/${expId}/status`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ action: 'PUBLISH' });
  assert.equal(expPublish.status, 400);
  assert.equal(expPublish.body.error.code, 'CANNOT_PUBLISH_EXPIRED');

  // Admin list returns statusCounts
  const adminList = await request(app)
    .get('/api/v1/gov/admin/posts')
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(adminList.status, 200);
  assert.equal(adminList.body.data.statusCounts.PUBLISHED, 1);
  assert.equal(adminList.body.data.statusCounts.VERIFIED, 1);
});

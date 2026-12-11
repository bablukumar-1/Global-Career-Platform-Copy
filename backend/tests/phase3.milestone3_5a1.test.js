import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/gljobfinder_phase3_m35a1_test?replicaSet=rs0';
process.env.JWT_ACCESS_SECRET = 'test-secret-key-with-more-than-32-characters-0123456789';

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { AuditLog } = await import('../src/models/auditLog.model.js');
const { Session } = await import('../src/models/session.model.js');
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
    Session.deleteMany({}),
    AuditLog.collection.deleteMany({}),
    Setting.deleteMany({})
  ]);

  await Setting.create({
    key: 'country_hierarchies',
    category: 'locations',
    value: {
      IN: [{ depth: 1, key: 'state', label: 'State' }],
      US: [{ depth: 1, key: 'state', label: 'State' }]
    }
  });
});

test('Milestone 3.5A-1: Owner User Management, RBAC isolation, suspend/reactivate, session revocation, and countryCode validation', async () => {
  const passwordHash = await hashPassword('StrongPass123!');

  const [owner, adminIN, adminOther, candIN, empUS, freelancerIN] = await User.create([
    { email: 'owner@test.com', passwordHash, fullName: 'Platform Owner', roleCode: 'OWNER' },
    {
      email: 'admin-in@test.com',
      passwordHash,
      fullName: 'Admin India',
      roleCode: 'ADMIN',
      countryCode: 'IN',
      delegatedPermissions: ['users:read', 'users:suspend'],
      delegatedScope: { portals: ['PRIVATE'], countries: ['IN'] }
    },
    {
      email: 'admin-other@test.com',
      passwordHash,
      fullName: 'Admin Other',
      roleCode: 'ADMIN',
      countryCode: 'US',
      delegatedPermissions: ['users:read'],
      delegatedScope: { portals: ['PRIVATE'], countries: ['US'] }
    },
    {
      email: 'cand-in@test.com',
      passwordHash,
      fullName: 'Candidate India',
      roleCode: 'CANDIDATE',
      countryCode: 'IN'
    },
    {
      email: 'emp-us@test.com',
      passwordHash,
      fullName: 'Employer USA',
      roleCode: 'EMPLOYER',
      countryCode: 'US'
    },
    {
      email: 'free-in@test.com',
      passwordHash,
      fullName: 'Freelancer India',
      roleCode: 'FREELANCER',
      countryCode: 'IN'
    }
  ]);

  const ownerToken = signAccessToken({ id: owner._id.toString(), roleCode: 'OWNER' });
  const adminINToken = signAccessToken({ id: adminIN._id.toString(), roleCode: 'ADMIN' });
  const candToken = signAccessToken({ id: candIN._id.toString(), roleCode: 'CANDIDATE' });
  const empToken = signAccessToken({ id: empUS._id.toString(), roleCode: 'EMPLOYER' });
  const freeToken = signAccessToken({ id: freelancerIN._id.toString(), roleCode: 'FREELANCER' });

  // Registration countryCode validation
  const badCountryReg = await request(app).post('/api/v1/auth/register').send({
    email: 'new-bad@test.com',
    password: 'StrongPass123!',
    fullName: 'New User',
    role: 'CANDIDATE',
    countryCode: 'ZZ'
  });
  assert.equal(badCountryReg.status, 400);

  const validCountryReg = await request(app).post('/api/v1/auth/register').send({
    email: 'new-in@test.com',
    password: 'StrongPass123!',
    fullName: 'Registered India',
    role: 'CANDIDATE',
    countryCode: 'IN'
  });
  assert.equal(validCountryReg.status, 201);
  assert.equal(validCountryReg.body.data.user.countryCode, 'IN');

  // Standard roles denied (403)
  for (const tok of [candToken, empToken, freeToken]) {
    const r = await request(app)
      .get('/api/v1/admin/users')
      .set('Authorization', `Bearer ${tok}`);
    assert.equal(r.status, 403);
  }

  // Owner lists all users with pagination and safe fields (no passwordHash)
  const ownerList = await request(app)
    .get('/api/v1/admin/users?page=1&limit=3')
    .set('Authorization', `Bearer ${ownerToken}`)
    .expect(200);
  assert.equal(ownerList.body.data.items.length, 3);
  assert.equal(ownerList.body.meta.total, 7);
  assert.equal(ownerList.body.data.items[0].passwordHash, undefined);

  // Filter by countryCode & roleCode & search
  const filteredUS = await request(app)
    .get('/api/v1/admin/users?countryCode=US&roleCode=EMPLOYER&q=Employer')
    .set('Authorization', `Bearer ${ownerToken}`)
    .expect(200);
  assert.equal(filteredUS.body.data.items.length, 1);
  assert.equal(filteredUS.body.data.items[0].email, 'emp-us@test.com');

  // Admin never sees OWNER or ADMIN accounts, and cannot query roleCode=OWNER/ADMIN or out-of-scope country
  const adminList = await request(app)
    .get('/api/v1/admin/users')
    .set('Authorization', `Bearer ${adminINToken}`)
    .expect(200);
  assert.ok(adminList.body.data.items.every((u) => u.roleCode !== 'OWNER' && u.roleCode !== 'ADMIN'));
  assert.ok(adminList.body.data.items.every((u) => u.countryCode === 'IN'));

  await request(app)
    .get('/api/v1/admin/users?roleCode=OWNER')
    .set('Authorization', `Bearer ${adminINToken}`)
    .expect(403);

  await request(app)
    .get(`/api/v1/admin/users/${owner._id}`)
    .set('Authorization', `Bearer ${adminINToken}`)
    .expect(403);

  await request(app)
    .get(`/api/v1/admin/users/${adminOther._id}`)
    .set('Authorization', `Bearer ${adminINToken}`)
    .expect(403);

  // Self-lockout & Last Owner protection
  await request(app)
    .patch(`/api/v1/admin/users/${owner._id}/status`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ status: 'SUSPENDED', reason: 'Attempt self lockout' })
    .expect(400);

  await request(app)
    .patch(`/api/v1/admin/users/${owner._id}/status`)
    .set('Authorization', `Bearer ${adminINToken}`)
    .send({ status: 'SUSPENDED', reason: 'Admin attempt on owner' })
    .expect(403);

  await request(app)
    .patch(`/api/v1/admin/users/${adminOther._id}/status`)
    .set('Authorization', `Bearer ${adminINToken}`)
    .send({ status: 'SUSPENDED', reason: 'Admin attempt on admin' })
    .expect(403);

  // Active session created for candIN, then suspended by Admin IN -> session revoked & /me returns 401
  await Session.create({
    userId: candIN._id,
    tokenFamilyId: 'fam-1',
    refreshTokenHash: 'hash-cand-1',
    expiresAt: new Date(Date.now() + 3600000)
  });

  const suspendRes = await request(app)
    .patch(`/api/v1/admin/users/${candIN._id}/status`)
    .set('Authorization', `Bearer ${adminINToken}`)
    .send({ status: 'SUSPENDED', reason: 'Policy violation verified' })
    .expect(200);
  assert.equal(suspendRes.body.data.user.status, 'SUSPENDED');
  assert.equal(suspendRes.body.data.revokedSessionsCount, 1);

  const activeSessionsAfter = await Session.countDocuments({ userId: candIN._id, revokedAt: null });
  assert.equal(activeSessionsAfter, 0);

  // Suspended candidate's existing JWT is rejected immediately
  await request(app)
    .get('/api/v1/me')
    .set('Authorization', `Bearer ${candToken}`)
    .expect(401);

  // Detail view shows audit history
  const detailRes = await request(app)
    .get(`/api/v1/admin/users/${candIN._id}`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .expect(200);
  assert.ok(detailRes.body.data.auditLogs.some((l) => l.action === 'USER_SUSPENDED'));

  // Reactivate candidate
  const reactivateRes = await request(app)
    .patch(`/api/v1/admin/users/${candIN._id}/status`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ status: 'ACTIVE', reason: 'Reviewed and restored' })
    .expect(200);
  assert.equal(reactivateRes.body.data.user.status, 'ACTIVE');

  const auditCount = await AuditLog.countDocuments({
    resourceType: 'User',
    resourceId: candIN._id.toString()
  });
  assert.ok(auditCount >= 2);
});

test('Milestone 3.5A-1 Expansion: Owner Admin Permission Management (Add, Edit, Delete, View, Scope, Audit)', async () => {
  const passwordHash = await hashPassword('StrongPass123!');
  const [owner, admin, candidate] = await User.create([
    { email: 'owner-perm@test.com', passwordHash, fullName: 'Owner', roleCode: 'OWNER' },
    {
      email: 'admin-perm@test.com',
      passwordHash,
      fullName: 'Scoped Admin',
      roleCode: 'ADMIN',
      delegatedPermissions: ['users:read'],
      delegatedScope: { portals: ['PRIVATE'], countries: ['IN'] }
    },
    { email: 'cand-perm@test.com', passwordHash, fullName: 'Candidate', roleCode: 'CANDIDATE' }
  ]);

  const ownerToken = signAccessToken({ id: owner._id.toString(), roleCode: 'OWNER' });
  const adminToken = signAccessToken({ id: admin._id.toString(), roleCode: 'ADMIN' });
  const candToken = signAccessToken({ id: candidate._id.toString(), roleCode: 'CANDIDATE' });

  // ADMIN and standard user receive 403 on all permission-management APIs
  for (const tok of [adminToken, candToken]) {
    await request(app)
      .get(`/api/v1/owner/admins/${admin._id}/permissions`)
      .set('Authorization', `Bearer ${tok}`)
      .expect(403);
    await request(app)
      .post(`/api/v1/owner/admins/${admin._id}/permissions/grant`)
      .set('Authorization', `Bearer ${tok}`)
      .send({ permissions: ['gov:read'] })
      .expect(403);
    await request(app)
      .delete(`/api/v1/owner/admins/${admin._id}/permissions/users:read`)
      .set('Authorization', `Bearer ${tok}`)
      .expect(403);
  }

  // OWNER account protected
  await request(app)
    .get(`/api/v1/owner/admins/${owner._id}/permissions`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .expect(403);

  // Add permission
  const grantRes = await request(app)
    .post(`/api/v1/owner/admins/${admin._id}/permissions/grant`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ permissions: ['gov:read'], reason: 'Grant gov read' })
    .expect(200);
  assert.ok(grantRes.body.data.admin.delegatedPermissions.includes('gov:read'));

  // Invalid/unconfigured country scope rejected (400)
  await request(app)
    .patch(`/api/v1/owner/admins/${admin._id}/permissions`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ scope: { countries: ['ZZ'] } })
    .expect(400);

  // Edit permissions & country scope -> takes effect immediately
  const editRes = await request(app)
    .patch(`/api/v1/owner/admins/${admin._id}/permissions`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({
      permissions: ['users:read', 'gov:read', 'jobs:read'],
      scope: { countries: ['US'], portals: ['PRIVATE', 'GOV'] },
      reason: 'Switch scope to US'
    })
    .expect(200);
  assert.deepEqual(editRes.body.data.admin.delegatedScope.countries, ['US']);

  // Admin now blocked from IN user list because scope changed to US immediately
  await request(app)
    .get('/api/v1/admin/users?countryCode=IN')
    .set('Authorization', `Bearer ${adminToken}`)
    .expect(403);

  // Delete permission
  const delRes = await request(app)
    .delete(`/api/v1/owner/admins/${admin._id}/permissions/jobs:read`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ reason: 'No longer needed' })
    .expect(200);
  assert.ok(!delRes.body.data.admin.delegatedPermissions.includes('jobs:read'));

  // Inspect permissions & audit history
  const detailRes = await request(app)
    .get(`/api/v1/owner/admins/${admin._id}/permissions`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .expect(200);
  const actions = detailRes.body.data.auditLogs.map((l) => l.action);
  assert.ok(actions.includes('ADMIN_PERMISSION_GRANTED'));
  assert.ok(actions.includes('ADMIN_PERMISSIONS_UPDATED'));
  assert.ok(actions.includes('ADMIN_PERMISSION_REMOVED'));
});

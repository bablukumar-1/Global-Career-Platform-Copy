import assert from 'node:assert/strict';
import test, { after, before, beforeEach } from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/gljobfinder_phase3_m2_test?replicaSet=rs0';
process.env.JWT_ACCESS_SECRET = 'test-secret-key-with-more-than-32-characters-0123456789';

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { User } = await import('../src/models/user.model.js');
const { Session } = await import('../src/models/session.model.js');
const { Setting } = await import('../src/models/setting.model.js');
const { Location } = await import('../src/models/location.model.js');
const { Category } = await import('../src/models/category.model.js');
const { Skill } = await import('../src/models/skill.model.js');
const { AuditLog } = await import('../src/models/auditLog.model.js');
const { hashPassword } = await import('../src/modules/auth/auth.service.js');
const { ROLES } = await import('../src/modules/rbac/rbac.constants.js');

const app = createApp({ rateLimitConfig: { loginMax: 100, authMax: 200 } });

async function setupOwnerAndAdmin() {
  const pwHash = await hashPassword('OwnerPass1234');
  await User.create({
    email: 'owner.m2@example.com',
    passwordHash: pwHash,
    fullName: 'Owner M2',
    roleCode: ROLES.OWNER,
    isEmailVerified: true,
    status: 'ACTIVE'
  });

  const ownerLogin = await request(app).post('/api/v1/auth/login').send({
    email: 'owner.m2@example.com',
    password: 'OwnerPass1234'
  });
  const ownerToken = ownerLogin.body.data.accessToken;

  await request(app)
    .post('/api/v1/owner/admins')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({
      email: 'admin.in.m2@example.com',
      fullName: 'India Location Admin',
      password: 'AdminPass1234',
      permissions: ['locations:read', 'locations:write', 'taxonomy:read'],
      scope: { portals: ['GOV'], countries: ['IN'] }
    });

  const adminLogin = await request(app).post('/api/v1/auth/login').send({
    email: 'admin.in.m2@example.com',
    password: 'AdminPass1234'
  });
  const adminToken = adminLogin.body.data.accessToken;

  return { ownerToken, adminToken };
}

before(async () => {
  await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 5000 });
  await Promise.all([
    User.syncIndexes(),
    Setting.syncIndexes(),
    Location.syncIndexes(),
    Category.syncIndexes(),
    Skill.syncIndexes()
  ]);
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Session.deleteMany({}),
    Setting.deleteMany({}),
    Location.deleteMany({}),
    Category.deleteMany({}),
    Skill.deleteMany({})
  ]);
  await AuditLog.collection.deleteMany({});
});

after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.connection.close();
});

test('Locations: public read, hierarchy validation, duplicate prevention, country scope RBAC, and extensible country', async () => {
  const { ownerToken, adminToken } = await setupOwnerAndAdmin();

  // Public countries endpoint returns default 5 countries
  const countriesRes = await request(app).get('/api/v1/locations/countries');
  assert.equal(countriesRes.status, 200);
  const codes = countriesRes.body.data.countries.map((c) => c.countryCode);
  for (const code of ['IN', 'US', 'AE', 'GB', 'RU']) {
    assert.ok(codes.includes(code));
  }

  // Admin with IN scope can create depth-1 State in IN
  const inState = await request(app)
    .post('/api/v1/locations/IN/nodes')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ name: 'Maharashtra', levelKey: 'state', levelDepth: 1 });
  assert.equal(inState.status, 201);
  const stateId = inState.body.data.node._id;

  // Duplicate under same parent rejected (409)
  const dupState = await request(app)
    .post('/api/v1/locations/IN/nodes')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ name: 'Maharashtra', levelKey: 'state', levelDepth: 1 });
  assert.equal(dupState.status, 409);

  // Depth 2 without parentId rejected (400)
  const missingParent = await request(app)
    .post('/api/v1/locations/IN/nodes')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ name: 'Pune', levelKey: 'district', levelDepth: 2 });
  assert.equal(missingParent.status, 400);

  // Valid depth-2 District under Maharashtra
  const inDistrict = await request(app)
    .post('/api/v1/locations/IN/nodes')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ name: 'Pune', levelKey: 'district', levelDepth: 2, parentId: stateId });
  assert.equal(inDistrict.status, 201);
  assert.equal(inDistrict.body.data.node.ancestorIds[0], stateId);

  // Admin with IN scope cannot create node in US (403)
  const outOfScope = await request(app)
    .post('/api/v1/locations/US/nodes')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ name: 'Texas', levelKey: 'state', levelDepth: 1 });
  assert.equal(outOfScope.status, 403);

  // Owner adds a new country hierarchy (CA) without schema redesign
  const addCa = await request(app)
    .post('/api/v1/locations/CA/hierarchy')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({
      countryName: 'Canada',
      levels: [
        { depth: 1, key: 'province', label: 'Province' },
        { depth: 2, key: 'city', label: 'City' }
      ]
    });
  assert.equal(addCa.status, 200);

  const caProvince = await request(app)
    .post('/api/v1/locations/CA/nodes')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ name: 'Ontario', levelKey: 'province', levelDepth: 1 });
  assert.equal(caProvince.status, 201);

  // Public read nodes with search
  const listIn = await request(app).get('/api/v1/locations/IN/nodes?q=Pune');
  assert.equal(listIn.status, 200);
  assert.equal(listIn.body.data.items.length, 1);
  assert.equal(listIn.body.data.items[0].name, 'Pune');
});

test('Taxonomy: public read, duplicate prevention, and permission enforcement', async () => {
  const { ownerToken, adminToken } = await setupOwnerAndAdmin();

  // Admin without taxonomy:write cannot create category or skill (403)
  const deniedCat = await request(app)
    .post('/api/v1/categories')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ name: 'Gov Jobs', portalScope: ['GOV'] });
  assert.equal(deniedCat.status, 403);

  // Owner creates category and skill
  const catRes = await request(app)
    .post('/api/v1/categories')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ name: 'Government Jobs', portalScope: ['GOV'] });
  assert.equal(catRes.status, 201);

  const dupCat = await request(app)
    .post('/api/v1/categories')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ name: 'Government Jobs', portalScope: ['GOV'] });
  assert.equal(dupCat.status, 409);

  const skillRes = await request(app)
    .post('/api/v1/skills')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ name: 'TypeScript' });
  assert.equal(skillRes.status, 201);

  const dupSkill = await request(app)
    .post('/api/v1/skills')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ name: 'typescript' });
  assert.equal(dupSkill.status, 409);

  const publicCats = await request(app).get('/api/v1/categories?portal=GOV');
  assert.equal(publicCats.status, 200);
  assert.equal(publicCats.body.data.items.length, 1);

  const publicSkills = await request(app).get('/api/v1/skills?q=type');
  assert.equal(publicSkills.status, 200);
  assert.equal(publicSkills.body.data.items.length, 1);
});

test('Settings & Audit: Admin is blocked from Owner settings; Owner updates are audited and OCC-protected', async () => {
  const { ownerToken, adminToken } = await setupOwnerAndAdmin();

  const adminGet = await request(app)
    .get('/api/v1/owner/settings')
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(adminGet.status, 403);

  const adminPatch = await request(app)
    .patch('/api/v1/owner/settings/feature_flags')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ value: { maintenanceMode: true } });
  assert.equal(adminPatch.status, 403);

  const createSetting = await request(app)
    .patch('/api/v1/owner/settings/feature_flags')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ value: { maintenanceMode: false }, description: 'Platform feature flags' });
  assert.equal(createSetting.status, 200);
  assert.equal(createSetting.body.data.setting.__v, 0);

  // Stale OCC version returns 409
  await request(app)
    .patch('/api/v1/owner/settings/feature_flags')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ value: { maintenanceMode: true }, version: 0 });

  const staleSetting = await request(app)
    .patch('/api/v1/owner/settings/feature_flags')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ value: { maintenanceMode: false }, version: 0 });
  assert.equal(staleSetting.status, 409);

  const logsRes = await request(app)
    .get('/api/v1/owner/audit-logs?action=SETTING_UPDATED')
    .set('Authorization', `Bearer ${ownerToken}`);
  assert.equal(logsRes.status, 200);
  assert.equal(logsRes.body.data.items.length, 1);
});

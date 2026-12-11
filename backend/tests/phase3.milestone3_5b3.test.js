import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/gljobfinder_phase3_m3_5b3_test?replicaSet=rs0';
process.env.JWT_ACCESS_SECRET = 'test-secret-key-with-more-than-32-characters-0123456789';

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { Alert } = await import('../src/models/alert.model.js');
const { AlertSubscription } = await import('../src/models/alertSubscription.model.js');
const { AuditLog } = await import('../src/models/auditLog.model.js');
const { Category } = await import('../src/models/category.model.js');
const { Employer } = await import('../src/models/employer.model.js');
const { GovernmentPost } = await import('../src/models/governmentPost.model.js');
const { Job } = await import('../src/models/job.model.js');
const { Location } = await import('../src/models/location.model.js');
const { Setting } = await import('../src/models/setting.model.js');
const { User } = await import('../src/models/user.model.js');
const { hashPassword } = await import('../src/modules/auth/auth.service.js');
const { signAccessToken } = await import('../src/modules/auth/token.service.js');

const app = createApp();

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
    Job.deleteMany({}),
    GovernmentPost.deleteMany({}),
    Alert.deleteMany({}),
    AlertSubscription.deleteMany({}),
    Location.deleteMany({}),
    Category.deleteMany({}),
    Setting.deleteMany({}),
    AuditLog.collection.deleteMany({})
  ]);
});

test('Milestone 3.5B-3: Global Search, Alerts Hub, Admin Alerts Console RBAC/scopes, and Portal availability', async () => {
  const passwordHash = await hashPassword('StrongPass123!');

  const [owner, empUser, candUser, adminReadIN, adminWriteIN, adminPinIN] = await User.create([
    { email: 'owner@test.com', passwordHash, fullName: 'Platform Owner', roleCode: 'OWNER' },
    { email: 'emp@test.com', passwordHash, fullName: 'Employer Rep', roleCode: 'EMPLOYER', countryCode: 'IN' },
    { email: 'cand@test.com', passwordHash, fullName: 'Candidate User', roleCode: 'CANDIDATE', countryCode: 'IN' },
    {
      email: 'admin-read@test.com',
      passwordHash,
      fullName: 'Admin Read IN',
      roleCode: 'ADMIN',
      delegatedPermissions: ['alerts:read'],
      delegatedScope: { portals: ['GOV', 'PRIVATE'], countries: ['IN'] }
    },
    {
      email: 'admin-write@test.com',
      passwordHash,
      fullName: 'Admin Write IN',
      roleCode: 'ADMIN',
      delegatedPermissions: ['alerts:read', 'alerts:write'],
      delegatedScope: { portals: ['GOV'], countries: ['IN'] }
    },
    {
      email: 'admin-pin@test.com',
      passwordHash,
      fullName: 'Admin Pin IN',
      roleCode: 'ADMIN',
      delegatedPermissions: ['alerts:read', 'alerts:pin'],
      delegatedScope: { portals: ['GOV', 'PRIVATE'], countries: ['IN'] }
    }
  ]);

  const ownerToken = signAccessToken({ id: owner._id.toString(), roleCode: 'OWNER' });
  const candToken = signAccessToken({ id: candUser._id.toString(), roleCode: 'CANDIDATE' });
  const readToken = signAccessToken({ id: adminReadIN._id.toString(), roleCode: 'ADMIN' });
  const writeToken = signAccessToken({ id: adminWriteIN._id.toString(), roleCode: 'ADMIN' });
  const pinToken = signAccessToken({ id: adminPinIN._id.toString(), roleCode: 'ADMIN' });

  const inState = await Location.create({
    countryCode: 'IN',
    levelKey: 'state',
    levelDepth: 1,
    name: 'Maharashtra',
    slug: 'maharashtra'
  });
  const inCity = await Location.create({
    countryCode: 'IN',
    levelKey: 'city',
    levelDepth: 2,
    name: 'Mumbai',
    slug: 'mumbai',
    parentId: inState._id,
    ancestorIds: [inState._id]
  });
  const category = await Category.create({ name: 'Cloud & DevOps', slug: 'cloud-devops', scope: 'JOBS' });

  const employer = await Employer.create({
    userId: empUser._id,
    companyName: 'CloudWorks',
    slug: 'cloudworks',
    description: 'Cloud infrastructure company',
    countryCode: 'IN',
    locationId: inState._id,
    industryCategoryId: category._id,
    verificationStatus: 'VERIFIED'
  });

  // Seed published & non-published listings
  const [pubJob, draftJob] = await Job.create([
    {
      employerId: employer._id,
      createdBy: empUser._id,
      companyName: employer.companyName,
      title: 'Kubernetes Site Reliability Engineer',
      slug: 'kubernetes-sre',
      description: '<p>Manage Kubernetes clusters across regions.</p>',
      categoryId: category._id,
      countryCode: 'IN',
      locationIds: [inCity._id],
      workMode: 'HYBRID',
      employmentType: 'FULL_TIME',
      applyMode: 'INTERNAL',
      verificationStatus: 'VERIFIED',
      publicationStatus: 'PUBLISHED',
      publishedAt: new Date()
    },
    {
      employerId: employer._id,
      createdBy: empUser._id,
      companyName: employer.companyName,
      title: 'Draft Secret Role',
      slug: 'draft-secret-role',
      description: '<p>Draft role should never appear in search or alerts.</p>',
      categoryId: category._id,
      countryCode: 'IN',
      workMode: 'REMOTE',
      employmentType: 'FULL_TIME',
      applyMode: 'INTERNAL',
      verificationStatus: 'PENDING',
      publicationStatus: 'DRAFT'
    }
  ]);

  const [pubGovIN, pubGovUS, draftGovIN] = await GovernmentPost.create([
    {
      postType: 'JOB',
      title: 'ISRO Scientist Recruitment 2026',
      slug: 'isro-scientist-2026',
      departmentName: 'ISRO',
      countryCode: 'IN',
      locationIds: [inCity._id],
      sourceOrganization: 'ISRO',
      sourceUrl: 'https://isro.gov.in/careers',
      verificationStatus: 'PUBLISHED',
      publishedAt: new Date(),
      createdBy: owner._id
    },
    {
      postType: 'RESULT',
      title: 'US Federal Exam Result',
      slug: 'us-federal-exam-result',
      departmentName: 'OPM',
      countryCode: 'US',
      isNational: true,
      sourceOrganization: 'OPM',
      sourceUrl: 'https://usajobs.gov/result',
      verificationStatus: 'PUBLISHED',
      publishedAt: new Date(),
      createdBy: owner._id
    },
    {
      postType: 'NOTIFICATION',
      title: 'Draft Gov Notification',
      slug: 'draft-gov-notification',
      departmentName: 'NIC',
      countryCode: 'IN',
      sourceOrganization: 'NIC',
      sourceUrl: 'https://nic.in/draft',
      verificationStatus: 'DRAFT',
      createdBy: owner._id
    }
  ]);

  // 1. Global Search tests
  const allSearch = await request(app).get('/api/v1/search').expect(200);
  assert.equal(allSearch.body.data.items.length, 3);
  assert.ok(allSearch.body.data.items.every((i) => !i.title.includes('Draft')));

  // Keyword + subtree location filter
  const kwSearch = await request(app)
    .get(`/api/v1/search?q=Kubernetes&locationId=${inState._id.toString()}`)
    .expect(200);
  assert.equal(kwSearch.body.data.items.length, 1);
  assert.equal(kwSearch.body.data.items[0].route, '/jobs/detail/kubernetes-sre');

  // 2. Admin Alerts Console RBAC & scope checks
  // alerts:read Admin CANNOT create or pin
  await request(app)
    .post('/api/v1/alerts/admin')
    .set('Authorization', `Bearer ${readToken}`)
    .send({ targetType: 'GOV_POST', targetId: pubGovIN._id.toString() })
    .expect(403);

  // alerts:write Admin (portals: ['GOV'], countries: ['IN']) CAN create for IN GOV_POST
  const createGovAlert = await request(app)
    .post('/api/v1/alerts/admin')
    .set('Authorization', `Bearer ${writeToken}`)
    .send({
      targetType: 'GOV_POST',
      targetId: pubGovIN._id.toString(),
      title: 'ISRO Scientist 2026 — Priority Alert'
    })
    .expect(201);
  const govAlertId = createGovAlert.body.data.alert._id;

  // alerts:write Admin CANNOT create for US GOV_POST (outside country scope)
  await request(app)
    .post('/api/v1/alerts/admin')
    .set('Authorization', `Bearer ${writeToken}`)
    .send({ targetType: 'GOV_POST', targetId: pubGovUS._id.toString() })
    .expect(403);

  // alerts:write Admin CANNOT create for PRIVATE JOB (outside portal scope)
  await request(app)
    .post('/api/v1/alerts/admin')
    .set('Authorization', `Bearer ${writeToken}`)
    .send({ targetType: 'JOB', targetId: pubJob._id.toString() })
    .expect(403);

  // alerts:write Admin CANNOT pin (requires alerts:pin)
  await request(app)
    .patch(`/api/v1/alerts/admin/${govAlertId}/pin`)
    .set('Authorization', `Bearer ${writeToken}`)
    .send({ isPinned: true })
    .expect(403);

  // alerts:pin Admin CAN pin IN alert, CANNOT edit title (requires alerts:write)
  await request(app)
    .patch(`/api/v1/alerts/admin/${govAlertId}`)
    .set('Authorization', `Bearer ${pinToken}`)
    .send({ title: 'Unauthorized Edit' })
    .expect(403);

  const pinRes = await request(app)
    .patch(`/api/v1/alerts/admin/${govAlertId}/pin`)
    .set('Authorization', `Bearer ${pinToken}`)
    .send({ isPinned: true })
    .expect(200);
  assert.equal(pinRes.body.data.alert.isPinned, true);

  // alerts:write Admin edits and toggles status
  const editRes = await request(app)
    .patch(`/api/v1/alerts/admin/${govAlertId}`)
    .set('Authorization', `Bearer ${writeToken}`)
    .send({ title: 'ISRO Scientist 2026 — Updated Alert' })
    .expect(200);
  assert.equal(editRes.body.data.alert.title, 'ISRO Scientist 2026 — Updated Alert');

  // 3. Alerts Hub returns pinned alert first + deduplicated live listings
  const hubRes = await request(app).get('/api/v1/alerts/hub').expect(200);
  assert.equal(hubRes.body.data.items.length, 3);
  assert.equal(hubRes.body.data.items[0].isPinned, true);
  assert.equal(hubRes.body.data.items[0].title, 'ISRO Scientist 2026 — Updated Alert');

  // User preference matching in Alerts Hub
  await AlertSubscription.create({
    userId: candUser._id,
    countries: ['IN'],
    postTypes: ['JOB'],
    keywords: 'ISRO',
    isActive: true
  });

  const prefHubRes = await request(app)
    .get('/api/v1/alerts/hub?usePreferences=true')
    .set('Authorization', `Bearer ${candToken}`)
    .expect(200);
  assert.equal(prefHubRes.body.data.preferencesApplied, true);
  assert.equal(prefHubRes.body.data.items.length, 1);
  assert.equal(prefHubRes.body.data.items[0].id, pubGovIN._id.toString());

  // 4. Portal disable / re-enable regression for Search & Alerts Hub
  await request(app)
    .patch('/api/v1/owner/portals/PRIVATE/status')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ enabled: false, maintenanceMessage: 'Private Jobs maintenance' })
    .expect(200);

  const blockedSearch = await request(app).get('/api/v1/search?portal=PRIVATE').expect(503);
  assert.equal(blockedSearch.body.error.code, 'PORTAL_DISABLED');

  const blockedHub = await request(app).get('/api/v1/alerts/hub?portal=PRIVATE').expect(503);
  assert.equal(blockedHub.body.error.code, 'PORTAL_DISABLED');

  const allSearchDisabled = await request(app).get('/api/v1/search').expect(200);
  assert.deepEqual(allSearchDisabled.body.data.disabledPortals, ['PRIVATE']);
  assert.ok(allSearchDisabled.body.data.items.every((i) => i.portalCode === 'GOV'));

  // Re-enable PRIVATE restores results
  await request(app)
    .patch('/api/v1/owner/portals/PRIVATE/status')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ enabled: true })
    .expect(200);

  const restoredSearch = await request(app).get('/api/v1/search').expect(200);
  assert.equal(restoredSearch.body.data.items.length, 3);

  // Audit logs recorded for alert management
  const [createdLog, updatedLog, pinnedLog] = await Promise.all([
    AuditLog.findOne({ action: 'ALERT_CREATED' }).lean(),
    AuditLog.findOne({ action: 'ALERT_UPDATED' }).lean(),
    AuditLog.findOne({ action: 'ALERT_PIN_UPDATED' }).lean()
  ]);
  assert.ok(createdLog);
  assert.ok(updatedLog);
  assert.ok(pinnedLog);
});

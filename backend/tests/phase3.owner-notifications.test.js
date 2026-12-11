import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/gljobfinder_phase3_owner_notif_test?replicaSet=rs0';
process.env.JWT_ACCESS_SECRET = 'test-secret-key-with-more-than-32-characters-0123456789';

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { AuditLog } = await import('../src/models/auditLog.model.js');
const { Category } = await import('../src/models/category.model.js');
const { Employer } = await import('../src/models/employer.model.js');
const { GovernmentPost } = await import('../src/models/governmentPost.model.js');
const { Job } = await import('../src/models/job.model.js');
const { Location } = await import('../src/models/location.model.js');
const { OwnerNotification } = await import('../src/models/ownerNotification.model.js');
const { Setting } = await import('../src/models/setting.model.js');
const { User } = await import('../src/models/user.model.js');
const { hashPassword } = await import('../src/modules/auth/auth.service.js');
const { signAccessToken } = await import('../src/modules/auth/token.service.js');
const { maybeCreateOwnerNotificationFromAudit } = await import(
  '../src/modules/owner/ownerNotifications.service.js'
);

const app = createApp();

test.before(async () => {
  await mongoose.connect(env.mongodbUri);
  await OwnerNotification.syncIndexes();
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
    Location.deleteMany({}),
    Category.deleteMany({}),
    Setting.deleteMany({}),
    OwnerNotification.deleteMany({}),
    AuditLog.collection.deleteMany({})
  ]);
});

test('Owner Activity Notification Center: ADMIN/EMPLOYER triggers, deduplication, RBAC, filters, and read state', async () => {
  const passwordHash = await hashPassword('StrongPass123!');

  const [owner, adminIN, employerUser, candidateUser] = await User.create([
    { email: 'owner@test.com', passwordHash, fullName: 'Platform Owner', roleCode: 'OWNER' },
    {
      email: 'admin-in@test.com',
      passwordHash,
      fullName: 'Admin India',
      roleCode: 'ADMIN',
      delegatedPermissions: ['gov:write', 'users:suspend'],
      delegatedScope: { portals: ['GOV'], countries: ['IN'] }
    },
    { email: 'emp@test.com', passwordHash, fullName: 'Acme Rep', roleCode: 'EMPLOYER', countryCode: 'US' },
    { email: 'cand@test.com', passwordHash, fullName: 'Candidate One', roleCode: 'CANDIDATE', countryCode: 'IN' }
  ]);

  const ownerToken = signAccessToken({ id: owner._id.toString(), roleCode: 'OWNER' });
  const adminToken = signAccessToken({ id: adminIN._id.toString(), roleCode: 'ADMIN' });
  const empToken = signAccessToken({ id: employerUser._id.toString(), roleCode: 'EMPLOYER' });
  const candToken = signAccessToken({ id: candidateUser._id.toString(), roleCode: 'CANDIDATE' });

  const [usState, category] = await Promise.all([
    Location.create({ countryCode: 'US', levelKey: 'state', levelDepth: 1, name: 'Texas', slug: 'texas' }),
    Category.create({ name: 'Engineering', slug: 'engineering', scope: 'JOBS' })
  ]);

  // 1. EMPLOYER creates profile & private job -> generates OwnerNotifications
  await request(app)
    .put('/api/v1/jobs/employer/profile')
    .set('Authorization', `Bearer ${empToken}`)
    .send({
      companyName: 'Acme Corp',
      countryCode: 'US',
      locationId: usState._id.toString(),
      description: 'Cloud software company'
    })
    .expect(200);

  await request(app)
    .post('/api/v1/jobs/employer/mine')
    .set('Authorization', `Bearer ${empToken}`)
    .send({
      title: 'Backend Node Engineer',
      description: '<p>Build resilient APIs and services using Node.js and MongoDB.</p>',
      categoryId: category._id.toString(),
      countryCode: 'US',
      workMode: 'REMOTE',
      employmentType: 'FULL_TIME',
      applyMode: 'INTERNAL',
      submitForReview: true
    })
    .expect(201);

  // 2. ADMIN creates Gov post -> generates OwnerNotification
  await request(app)
    .post('/api/v1/gov/admin/posts')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      postType: 'JOB',
      title: 'ISRO Technical Officer',
      departmentName: 'ISRO',
      countryCode: 'IN',
      isNational: true,
      sourceOrganization: 'ISRO',
      sourceUrl: 'https://isro.gov.in/jobs'
    })
    .expect(201);

  // 3. CANDIDATE registration/login/saved-items must NOT create OwnerNotification
  const candLogin = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: 'cand@test.com', password: 'StrongPass123!' })
    .expect(200);
  assert.equal(candLogin.body.success, true);

  // 4. Non-OWNER roles receive 403 on all /api/v1/owner/notifications* endpoints
  for (const tok of [adminToken, empToken, candToken]) {
    await request(app)
      .get('/api/v1/owner/notifications/unread-count')
      .set('Authorization', `Bearer ${tok}`)
      .expect(403);
    await request(app)
      .get('/api/v1/owner/notifications')
      .set('Authorization', `Bearer ${tok}`)
      .expect(403);
    await request(app)
      .patch('/api/v1/owner/notifications/read-all')
      .set('Authorization', `Bearer ${tok}`)
      .expect(403);
  }

  // 5. OWNER fetches unread count and lists notifications
  const unreadCountRes = await request(app)
    .get('/api/v1/owner/notifications/unread-count')
    .set('Authorization', `Bearer ${ownerToken}`)
    .expect(200);
  assert.equal(unreadCountRes.body.data.unreadCount, 3);

  const listRes = await request(app)
    .get('/api/v1/owner/notifications')
    .set('Authorization', `Bearer ${ownerToken}`)
    .expect(200);
  assert.equal(listRes.body.data.counts.total, 3);
  assert.equal(listRes.body.data.counts.unread, 3);
  assert.ok(listRes.body.data.items.every((i) => ['ADMIN', 'EMPLOYER'].includes(i.actorRole)));
  assert.ok(listRes.body.data.items.every((i) => i.email === undefined && i.passwordHash === undefined));

  // Filter by actorRole=ADMIN
  const adminOnlyRes = await request(app)
    .get('/api/v1/owner/notifications?actorRole=ADMIN')
    .set('Authorization', `Bearer ${ownerToken}`)
    .expect(200);
  assert.equal(adminOnlyRes.body.data.items.length, 1);
  assert.equal(adminOnlyRes.body.data.items[0].action, 'GOV_POST_CREATED');

  // 6. Duplicate prevention for the same AuditLog event
  const sampleAudit = await AuditLog.findOne({ action: 'GOV_POST_CREATED' }).lean();
  await maybeCreateOwnerNotificationFromAudit(sampleAudit);
  const countAfterDup = await OwnerNotification.countDocuments({ auditLogId: sampleAudit._id });
  assert.equal(countAfterDup, 1);

  // 7. Mark as Read & Mark All as Read update counts without mutating AuditLog
  const firstNotifId = adminOnlyRes.body.data.items[0]._id;
  const markOneRes = await request(app)
    .patch(`/api/v1/owner/notifications/${firstNotifId}/read`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .expect(200);
  assert.equal(markOneRes.body.data.notification.isRead, true);
  assert.equal(markOneRes.body.data.unreadCount, 2);

  const unreadViewRes = await request(app)
    .get('/api/v1/owner/notifications?view=unread')
    .set('Authorization', `Bearer ${ownerToken}`)
    .expect(200);
  assert.equal(unreadViewRes.body.data.items.length, 2);

  const markAllRes = await request(app)
    .patch('/api/v1/owner/notifications/read-all')
    .set('Authorization', `Bearer ${ownerToken}`)
    .expect(200);
  assert.equal(markAllRes.body.data.unreadCount, 0);
  assert.equal(markAllRes.body.data.modifiedCount, 2);

  // 8. Reconcile pre-existing/missed eligible AuditLog entries without duplicating or resetting read state
  const missedAudit = await AuditLog.create({
    actorId: sampleAudit.actorId,
    actorRole: 'EMPLOYER',
    action: 'PRIVATE_JOB_CREATED',
    resourceType: 'Job',
    resourceId: sampleAudit.resourceId,
    status: 'SUCCESS',
    summary: 'Missed hook private job',
    metadata: { portal: 'PRIVATE', countryCode: 'IN' },
  });

  const syncedUnreadRes = await request(app)
    .get('/api/v1/owner/notifications/unread-count')
    .set('Authorization', `Bearer ${ownerToken}`)
    .expect(200);
  assert.equal(syncedUnreadRes.body.data.unreadCount, 1);

  const syncedListRes = await request(app)
    .get('/api/v1/owner/notifications')
    .set('Authorization', `Bearer ${ownerToken}`)
    .expect(200);
  assert.equal(syncedListRes.body.data.counts.total, 4);
  assert.equal(syncedListRes.body.data.counts.unread, 1);
  assert.equal(
    await OwnerNotification.countDocuments({ auditLogId: missedAudit._id }),
    1
  );
  const previousReadNotif = await OwnerNotification.findById(firstNotifId).lean();
  assert.equal(previousReadNotif.isRead, true);
});

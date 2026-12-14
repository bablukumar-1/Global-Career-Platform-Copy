import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/gljobfinder_phase8_3_test?replicaSet=rs0';
process.env.JWT_ACCESS_SECRET = 'test-secret-key-with-more-than-32-characters-0123456789';

const { createApp } = await import('../src/app.js');
const { AuditLog } = await import('../src/models/auditLog.model.js');
const { OwnerNotification } = await import('../src/models/ownerNotification.model.js');
const { SupportInquiry } = await import('../src/models/supportInquiry.model.js');
const { User } = await import('../src/models/user.model.js');
const { hashPassword } = await import('../src/modules/auth/auth.service.js');
const { signAccessToken } = await import('../src/modules/auth/token.service.js');
const { ROLES } = await import('../src/modules/rbac/rbac.constants.js');

const TEST_DB_URI =
  process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/gljobfinder_phase8_3_test?replicaSet=rs0';

test('Phase 8.3: Contact & Support Inquiry Persistence + Admin/Owner Triage (OD-56)', async (t) => {
  await mongoose.connect(TEST_DB_URI);
  await mongoose.connection.dropDatabase();

  t.after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  await Promise.all([SupportInquiry.init(), User.init()]);

  const app = createApp();
  const passwordHash = await hashPassword('UserPass123!');
  const [admin, candidate] = await User.create([
    {
      email: 'admin.p83@example.com',
      fullName: 'Admin P83',
      roleCode: ROLES.ADMIN,
      delegatedPermissions: ['gov:read'],
      passwordHash,
      status: 'ACTIVE'
    },
    {
      email: 'cand.p83@example.com',
      fullName: 'Candidate P83',
      roleCode: ROLES.CANDIDATE,
      passwordHash,
      status: 'ACTIVE'
    }
  ]);

  const adminToken = signAccessToken(admin);
  const candidateToken = signAccessToken(candidate);

  // 1. Guest submits official-source correction inquiry (HTML stripped)
  const submitRes = await request(app)
    .post('/api/v1/support/inquiries')
    .send({
      name: 'Guest Reporter',
      email: 'guest.reporter@example.com',
      category: 'OFFICIAL_SOURCE_CORRECTION',
      portalCode: 'GOV',
      countryCode: 'IN',
      referenceUrl: 'https://upsc.gov.in/notice-123',
      subject: 'Update broken official PDF link',
      message: '<b>Notice:</b> The official notification PDF URL has moved to the new portal.'
    });
  assert.equal(submitRes.status, 201);
  assert.equal(submitRes.body.data.inquiry.status, 'OPEN');
  assert.ok(submitRes.body.data.inquiry.referenceCode.startsWith('INQ-'));
  const inquiryId = submitRes.body.data.inquiry.id;

  // 2. Non-admin candidate cannot list or update admin inquiries
  const candList = await request(app)
    .get('/api/v1/support/admin/inquiries')
    .set('Authorization', `Bearer ${candidateToken}`);
  assert.equal(candList.status, 403);

  // 3. Admin lists & resolves inquiry -> AuditLog + OwnerNotification created
  const adminList = await request(app)
    .get('/api/v1/support/admin/inquiries?category=OFFICIAL_SOURCE_CORRECTION')
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(adminList.status, 200);
  assert.equal(adminList.body.data.items.length, 1);
  assert.equal(adminList.body.data.items[0].message.includes('<b>'), false);

  const patchInReview = await request(app)
    .patch(`/api/v1/support/admin/inquiries/${inquiryId}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      status: 'IN_REVIEW',
      resolutionNote: 'Reviewing the submitted official government URL.'
    });
  assert.equal(patchInReview.status, 200);
  assert.equal(patchInReview.body.data.inquiry.status, 'IN_REVIEW');

  const patchRes = await request(app)
    .patch(`/api/v1/support/admin/inquiries/${inquiryId}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      status: 'RESOLVED',
      resolutionNote: 'Updated the official source link on the government post.'
    });
  assert.equal(patchRes.status, 200);
  assert.equal(patchRes.body.data.inquiry.status, 'RESOLVED');

  const auditCount = await AuditLog.countDocuments({
    resourceType: 'SupportInquiry',
    resourceId: inquiryId,
    action: 'SUPPORT_INQUIRY_UPDATED'
  });
  assert.equal(auditCount, 2);

  const ownerNotifCount = await OwnerNotification.countDocuments({
    resourceId: inquiryId,
    action: 'SUPPORT_INQUIRY_UPDATED'
  });
  assert.equal(ownerNotifCount, 2);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/gljobfinder_phase3_m35a2_test?replicaSet=rs0';
process.env.JWT_ACCESS_SECRET = 'test-secret-key-with-more-than-32-characters-0123456789';

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { AuditLog } = await import('../src/models/auditLog.model.js');
const { Employer } = await import('../src/models/employer.model.js');
const { GovernmentPost } = await import('../src/models/governmentPost.model.js');
const { Job } = await import('../src/models/job.model.js');
const { JobApplication } = await import('../src/models/jobApplication.model.js');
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
    JobApplication.deleteMany({}),
    AuditLog.collection.deleteMany({})
  ]);
});

test('Milestone 3.5A-2: Live Platform Overview RBAC, empty counts, aggregations, soft-delete exclusion, and activity limits', async () => {
  const passwordHash = await hashPassword('StrongPass123!');

  const [owner, adminWithAnalytics, candidate, employerUser, freelancer, _suspendedUser] = await User.create([
    { email: 'owner-ov@test.com', passwordHash, fullName: 'Owner', roleCode: 'OWNER', countryCode: 'IN' },
    {
      email: 'admin-ov@test.com',
      passwordHash,
      fullName: 'Admin',
      roleCode: 'ADMIN',
      delegatedPermissions: ['analytics:read'],
      delegatedScope: { portals: ['GOV'], countries: ['IN'] }
    },
    { email: 'cand-ov@test.com', passwordHash, fullName: 'Candidate', roleCode: 'CANDIDATE', countryCode: 'US' },
    { email: 'emp-ov@test.com', passwordHash, fullName: 'Employer', roleCode: 'EMPLOYER', countryCode: 'IN' },
    { email: 'free-ov@test.com', passwordHash, fullName: 'Freelancer', roleCode: 'FREELANCER', status: 'ACTIVE' },
    { email: 'susp-ov@test.com', passwordHash, fullName: 'Suspended', roleCode: 'CANDIDATE', status: 'SUSPENDED' }
  ]);

  const ownerToken = signAccessToken({ id: owner._id.toString(), roleCode: 'OWNER' });
  const adminToken = signAccessToken({ id: adminWithAnalytics._id.toString(), roleCode: 'ADMIN' });
  const candToken = signAccessToken({ id: candidate._id.toString(), roleCode: 'CANDIDATE' });
  const empToken = signAccessToken({ id: employerUser._id.toString(), roleCode: 'EMPLOYER' });
  const freeToken = signAccessToken({ id: freelancer._id.toString(), roleCode: 'FREELANCER' });

  // Non-OWNER roles denied (403)
  for (const tok of [adminToken, candToken, empToken, freeToken]) {
    await request(app)
      .get('/api/v1/owner/overview')
      .set('Authorization', `Bearer ${tok}`)
      .expect(403);
  }

  // Empty listings/audits return valid zero counts
  const emptyRes = await request(app)
    .get('/api/v1/owner/overview')
    .set('Authorization', `Bearer ${ownerToken}`)
    .expect(200);
  assert.equal(emptyRes.body.data.users.total, 6);
  assert.equal(emptyRes.body.data.users.active, 5);
  assert.equal(emptyRes.body.data.users.suspended, 1);
  assert.equal(emptyRes.body.data.govPosts.total, 0);
  assert.equal(emptyRes.body.data.privateJobs.total, 0);
  assert.equal(emptyRes.body.data.applications.submittedInternal, 0);
  assert.equal(emptyRes.body.data.applications.externalApplyClicks, 0);

  // Soft-deleted user excluded + extra users to test max-10 limit
  await User.create({
    email: 'deleted-ov@test.com',
    passwordHash,
    fullName: 'Deleted User',
    roleCode: 'CANDIDATE',
    isDeleted: true
  });
  for (let i = 0; i < 8; i += 1) {
    await User.create({
      email: `extra-${i}@test.com`,
      passwordHash,
      fullName: `Extra ${i}`,
      roleCode: 'CANDIDATE',
      countryCode: 'IN'
    });
  }

  // Gov posts (active published + pending + soft-deleted)
  await GovernmentPost.create([
    {
      postType: 'JOB',
      title: 'Gov Job 1',
      slug: 'gov-job-1',
      departmentName: 'Dept A',
      countryCode: 'IN',
      sourceOrganization: 'Gov Org',
      sourceUrl: 'https://gov.example.in',
      verificationStatus: 'PUBLISHED',
      publishedAt: new Date(),
      createdBy: owner._id
    },
    {
      postType: 'SCHOLARSHIP',
      title: 'Gov Scholarship 1',
      slug: 'gov-sch-1',
      departmentName: 'Dept B',
      countryCode: 'IN',
      sourceOrganization: 'Gov Org',
      sourceUrl: 'https://gov.example.in/sch',
      verificationStatus: 'PENDING_VERIFICATION',
      createdBy: owner._id
    },
    {
      postType: 'RESULT',
      title: 'Deleted Gov Result',
      slug: 'deleted-gov-result',
      departmentName: 'Dept C',
      countryCode: 'IN',
      sourceOrganization: 'Gov Org',
      sourceUrl: 'https://gov.example.in/res',
      verificationStatus: 'PUBLISHED',
      isDeleted: true,
      createdBy: owner._id
    }
  ]);

  // Private jobs + applications
  const empDoc = await Employer.create({
    userId: employerUser._id,
    companyName: 'Acme Corp',
    slug: 'acme-corp',
    countryCode: 'IN'
  });

  const [pubExtJob, pubIntJob] = await Job.create([
    {
      title: 'External Job',
      slug: 'ext-job-ov',
      employerId: empDoc._id,
      companyName: 'Acme Corp',
      description: '<p>External job description text.</p>',
      employmentType: 'FULL_TIME',
      workMode: 'REMOTE',
      countryCode: 'IN',
      applyMode: 'EXTERNAL',
      externalApplyUrl: 'https://acme.example.com/1',
      publicationStatus: 'PUBLISHED',
      verificationStatus: 'VERIFIED',
      applyClickCount: 7,
      createdBy: employerUser._id
    },
    {
      title: 'Internal Job',
      slug: 'int-job-ov',
      employerId: empDoc._id,
      companyName: 'Acme Corp',
      description: '<p>Internal job description text.</p>',
      employmentType: 'FULL_TIME',
      workMode: 'HYBRID',
      countryCode: 'IN',
      applyMode: 'INTERNAL',
      publicationStatus: 'PUBLISHED',
      verificationStatus: 'VERIFIED',
      applyClickCount: 1,
      createdBy: employerUser._id
    },
    {
      title: 'Deleted Job',
      slug: 'del-job-ov',
      employerId: empDoc._id,
      companyName: 'Acme Corp',
      description: '<p>Deleted job description text.</p>',
      employmentType: 'FULL_TIME',
      workMode: 'HYBRID',
      countryCode: 'IN',
      publicationStatus: 'PUBLISHED',
      verificationStatus: 'VERIFIED',
      applyClickCount: 99,
      isDeleted: true,
      createdBy: employerUser._id
    }
  ]);

  await JobApplication.create([
    {
      userId: candidate._id,
      jobId: pubExtJob._id,
      applyMode: 'EXTERNAL',
      status: 'APPLICATION_LINK_OPENED'
    },
    {
      userId: candidate._id,
      jobId: pubIntJob._id,
      applyMode: 'INTERNAL',
      status: 'SUBMITTED'
    }
  ]);

  // 12 Audit logs to verify cap of 10
  for (let i = 0; i < 12; i += 1) {
    await AuditLog.create({
      actorId: owner._id,
      actorRole: 'OWNER',
      action: `TEST_ACTION_${i}`,
      resourceType: 'User',
      status: 'SUCCESS',
      ipAddress: '127.0.0.1'
    });
  }

  const res = await request(app)
    .get('/api/v1/owner/overview?days=30')
    .set('Authorization', `Bearer ${ownerToken}`)
    .expect(200);

  const data = res.body.data;
  assert.equal(data.users.total, 14);
  assert.equal(data.govPosts.total, 2);
  assert.equal(data.govPosts.byPostType.JOB, 1);
  assert.equal(data.govPosts.byPostType.SCHOLARSHIP, 1);
  assert.equal(data.govPosts.byPostType.RESULT, 0);
  assert.equal(data.privateJobs.total, 2);
  assert.equal(data.applications.submittedInternal, 1);
  assert.equal(data.applications.externalApplyClicks, 8);
  assert.equal(data.applications.externalLinksOpened, 1);
  assert.equal(data.recentRegistrations.length, 10);
  assert.equal(data.recentAuditActivities.length, 10);
  assert.equal(data.recentRegistrations[0].passwordHash, undefined);
  assert.equal(data.recentAuditActivities[0].ipAddress, undefined);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/gljobfinder_phase8_2_test?replicaSet=rs0';
process.env.JWT_ACCESS_SECRET = 'test-secret-key-with-more-than-32-characters-0123456789';

const { createApp } = await import('../src/app.js');
const { AuditLog } = await import('../src/models/auditLog.model.js');
const { Employer } = await import('../src/models/employer.model.js');
const { EmployerReview } = await import('../src/models/employerReview.model.js');
const { Job } = await import('../src/models/job.model.js');
const { JobApplication } = await import('../src/models/jobApplication.model.js');
const { OwnerNotification } = await import('../src/models/ownerNotification.model.js');
const { User } = await import('../src/models/user.model.js');
const { hashPassword } = await import('../src/modules/auth/auth.service.js');
const { signAccessToken } = await import('../src/modules/auth/token.service.js');
const { ROLES } = await import('../src/modules/rbac/rbac.constants.js');

const TEST_DB_URI =
  process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/gljobfinder_phase8_2_test?replicaSet=rs0';

test('Phase 8.2: Verified Employer Ratings & Reviews (OD-55) & Internal Eligibility', async (t) => {
  await mongoose.connect(TEST_DB_URI);
  await mongoose.connection.dropDatabase();

  t.after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  await Promise.all([
    Employer.init(),
    EmployerReview.init(),
    Job.init(),
    JobApplication.init(),
    User.init()
  ]);

  const app = createApp();
  const passwordHash = await hashPassword('UserPass123!');

  const [owner, adminIn, adminUs, employerUser, candidateInternal, candidateExternal] = await User.create([
    {
      email: 'owner.p82@example.com',
      fullName: 'Owner P82',
      roleCode: ROLES.OWNER,
      passwordHash,
      status: 'ACTIVE'
    },
    {
      email: 'admin.in.p82@example.com',
      fullName: 'Admin IN P82',
      roleCode: ROLES.ADMIN,
      delegatedPermissions: ['jobs:read', 'jobs:moderate'],
      delegatedScope: { portals: ['PRIVATE'], countries: ['IN'] },
      passwordHash,
      status: 'ACTIVE'
    },
    {
      email: 'admin.us.p82@example.com',
      fullName: 'Admin US P82',
      roleCode: ROLES.ADMIN,
      delegatedPermissions: ['jobs:read', 'jobs:moderate'],
      delegatedScope: { portals: ['PRIVATE'], countries: ['US'] },
      passwordHash,
      status: 'ACTIVE'
    },
    {
      email: 'emp.p82@example.com',
      fullName: 'Employer P82',
      roleCode: ROLES.EMPLOYER,
      passwordHash,
      status: 'ACTIVE'
    },
    {
      email: 'cand.int.p82@example.com',
      fullName: 'Internal Candidate P82',
      roleCode: ROLES.CANDIDATE,
      passwordHash,
      status: 'ACTIVE'
    },
    {
      email: 'cand.ext.p82@example.com',
      fullName: 'External Candidate P82',
      roleCode: ROLES.CANDIDATE,
      passwordHash,
      status: 'ACTIVE'
    }
  ]);

  const employer = await Employer.create({
    userId: employerUser._id,
    companyName: 'Verified Tech Co',
    slug: 'verified-tech-co-p82',
    countryCode: 'IN',
    verificationStatus: 'VERIFIED'
  });

  const job = await Job.create({
    title: 'Senior Backend Engineer',
    slug: 'senior-backend-engineer-p82',
    employerId: employer._id,
    companyName: employer.companyName,
    description: 'Build distributed systems and resilient APIs.',
    employmentType: 'FULL_TIME',
    workMode: 'REMOTE',
    countryCode: 'IN',
    applyMode: 'INTERNAL',
    verificationStatus: 'VERIFIED',
    publicationStatus: 'PUBLISHED',
    publishedAt: new Date(),
    createdBy: employerUser._id
  });

  const candidateInternalToken = signAccessToken(candidateInternal);
  const candidateExternalToken = signAccessToken(candidateExternal);
  const adminInToken = signAccessToken(adminIn);
  const adminUsToken = signAccessToken(adminUs);

  // 1. Guest cannot submit internal application
  const guestApply = await request(app)
    .post(`/api/v1/jobs/detail/${job.slug}/apply`)
    .send({ coverNote: 'Guest attempt' });
  assert.equal(guestApply.status, 401);

  // 2. Non-applicant cannot review employer
  const nonAppReview = await request(app)
    .post(`/api/v1/jobs/detail/${job.slug}/employer-reviews`)
    .set('Authorization', `Bearer ${candidateInternalToken}`)
    .send({ rating: 5, comment: 'Trying to review before applying to the job.' });
  assert.equal(nonAppReview.status, 403);

  // 3. External-only applicant cannot review employer (OD-55)
  await JobApplication.create({
    userId: candidateExternal._id,
    jobId: job._id,
    employerId: employer._id,
    applyMode: 'EXTERNAL',
    status: 'APPLICATION_LINK_OPENED',
    appliedAt: new Date()
  });
  const extReview = await request(app)
    .post(`/api/v1/jobs/detail/${job.slug}/employer-reviews`)
    .set('Authorization', `Bearer ${candidateExternalToken}`)
    .send({ rating: 4, comment: 'External clickers should not be able to review.' });
  assert.equal(extReview.status, 403);

  // 4. Candidate submits INTERNAL application, then reviews employer (HTML stripped)
  const applyRes = await request(app)
    .post(`/api/v1/jobs/detail/${job.slug}/apply`)
    .set('Authorization', `Bearer ${candidateInternalToken}`)
    .send({ coverNote: 'Excited to contribute to your backend team.' });
  assert.equal(applyRes.status, 201);

  const createReviewRes = await request(app)
    .post(`/api/v1/jobs/detail/${job.slug}/employer-reviews`)
    .set('Authorization', `Bearer ${candidateInternalToken}`)
    .send({
      rating: 5,
      comment: '<script>alert(1)</script>Very transparent hiring process and prompt communication.'
    });
  assert.equal(createReviewRes.status, 201);
  assert.equal(createReviewRes.body.data.review.comment.includes('<script>'), false);
  const reviewId = createReviewRes.body.data.review._id;

  // Duplicate review rejected with 409
  const dupReviewRes = await request(app)
    .post(`/api/v1/jobs/detail/${job.slug}/employer-reviews`)
    .set('Authorization', `Bearer ${candidateInternalToken}`)
    .send({ rating: 4, comment: 'Duplicate review should be blocked by unique index.' });
  assert.equal(dupReviewRes.status, 409);

  // Public list shows ratingAverage = 5, ratingCount = 1
  const publicList1 = await request(app).get(`/api/v1/jobs/employers/${employer._id}/reviews`);
  assert.equal(publicList1.status, 200);
  assert.equal(publicList1.body.data.employer.ratingAverage, 5);
  assert.equal(publicList1.body.data.employer.ratingCount, 1);
  assert.equal(publicList1.body.data.items.length, 1);

  // 5. Report review (first succeeds, duplicate by same user fails with 409)
  const report1 = await request(app)
    .post(`/api/v1/jobs/employer-reviews/${reviewId}/report`)
    .set('Authorization', `Bearer ${candidateExternalToken}`)
    .send({ reason: 'Review appears inaccurate or misleading.' });
  assert.equal(report1.status, 200);
  assert.equal(report1.body.data.reportCount, 1);

  const reportDup = await request(app)
    .post(`/api/v1/jobs/employer-reviews/${reviewId}/report`)
    .set('Authorization', `Bearer ${candidateExternalToken}`)
    .send({ reason: 'Second report from same user should be rejected.' });
  assert.equal(reportDup.status, 409);

  // 6. Out-of-scope Admin blocked (US admin vs IN employer)
  const outScopeMod = await request(app)
    .patch(`/api/v1/jobs/admin/employer-reviews/${reviewId}/moderate`)
    .set('Authorization', `Bearer ${adminUsToken}`)
    .send({ action: 'HIDE', reason: 'Out of country scope moderation attempt.' });
  assert.equal(outScopeMod.status, 403);

  // In-scope Admin hides review -> aggregate drops to 0 + AuditLog + OwnerNotification created
  const hideRes = await request(app)
    .patch(`/api/v1/jobs/admin/employer-reviews/${reviewId}/moderate`)
    .set('Authorization', `Bearer ${adminInToken}`)
    .send({ action: 'HIDE', reason: 'Temporarily hidden while verifying report.' });
  assert.equal(hideRes.status, 200);
  assert.equal(hideRes.body.data.review.moderationStatus, 'HIDDEN');

  const publicListAfterHide = await request(app).get(`/api/v1/jobs/employers/${employer._id}/reviews`);
  assert.equal(publicListAfterHide.body.data.employer.ratingCount, 0);
  assert.equal(publicListAfterHide.body.data.items.length, 0);

  // Restore review
  const restoreRes = await request(app)
    .patch(`/api/v1/jobs/admin/employer-reviews/${reviewId}/moderate`)
    .set('Authorization', `Bearer ${adminInToken}`)
    .send({ action: 'RESTORE', reason: 'Verified authentic review after inspection.' });
  assert.equal(restoreRes.status, 200);
  assert.equal(restoreRes.body.data.review.moderationStatus, 'PUBLISHED');

  const auditCount = await AuditLog.countDocuments({
    resourceType: 'EmployerReview',
    resourceId: reviewId
  });
  assert.equal(auditCount, 2);

  const ownerNotifCount = await OwnerNotification.countDocuments({
    resourceId: reviewId,
    action: { $in: ['EMPLOYER_REVIEW_HIDE', 'EMPLOYER_REVIEW_RESTORE'] }
  });
  assert.equal(ownerNotifCount, 2);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/gljobfinder_phase3_m3_5b1_test?replicaSet=rs0';
process.env.JWT_ACCESS_SECRET = 'test-secret-key-with-more-than-32-characters-0123456789';

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { AuditLog } = await import('../src/models/auditLog.model.js');
const { Category } = await import('../src/models/category.model.js');
const { Employer } = await import('../src/models/employer.model.js');
const { Job } = await import('../src/models/job.model.js');
const { JobApplication } = await import('../src/models/jobApplication.model.js');
const { JobSeekerProfile } = await import('../src/models/jobSeekerProfile.model.js');
const { Location } = await import('../src/models/location.model.js');
const { Setting } = await import('../src/models/setting.model.js');
const { Skill } = await import('../src/models/skill.model.js');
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
    JobApplication.deleteMany({}),
    JobSeekerProfile.deleteMany({}),
    Location.deleteMany({}),
    Category.deleteMany({}),
    Skill.deleteMany({}),
    Setting.deleteMany({}),
    AuditLog.collection.deleteMany({})
  ]);

  await Setting.create({
    key: 'country_hierarchies',
    category: 'locations',
    value: {
      IN: [
        { depth: 1, key: 'state', label: 'State' },
        { depth: 2, key: 'city', label: 'City' }
      ],
      US: [{ depth: 1, key: 'state', label: 'State' }]
    }
  });
});

test('Milestone 3.5B-1: Internal/External applyMode, candidate internal apply, employer applicant review, ownership isolation, and PRIVATE portal disabled rules', async () => {
  const passwordHash = await hashPassword('StrongPass123!');

  const [owner, empUserA, empUserB, candidateA, candidateB] = await User.create([
    { email: 'owner@test.com', passwordHash, fullName: 'Platform Owner', roleCode: 'OWNER' },
    { email: 'emp-a@test.com', passwordHash, fullName: 'Employer A Rep', roleCode: 'EMPLOYER', countryCode: 'IN' },
    { email: 'emp-b@test.com', passwordHash, fullName: 'Employer B Rep', roleCode: 'EMPLOYER', countryCode: 'US' },
    {
      email: 'cand-a@test.com',
      passwordHash,
      fullName: 'Candidate Alpha',
      roleCode: 'CANDIDATE',
      countryCode: 'IN',
      isEmailVerified: true
    },
    {
      email: 'cand-b@test.com',
      passwordHash,
      fullName: 'Candidate Beta',
      roleCode: 'CANDIDATE',
      countryCode: 'US'
    }
  ]);

  const ownerToken = signAccessToken({ id: owner._id.toString(), roleCode: 'OWNER' });
  const empAToken = signAccessToken({ id: empUserA._id.toString(), roleCode: 'EMPLOYER' });
  const empBToken = signAccessToken({ id: empUserB._id.toString(), roleCode: 'EMPLOYER' });
  const candAToken = signAccessToken({ id: candidateA._id.toString(), roleCode: 'CANDIDATE' });

  const [inState, usState, category, skill] = await Promise.all([
    Location.create({ countryCode: 'IN', levelKey: 'state', levelDepth: 1, name: 'Karnataka', slug: 'karnataka' }),
    Location.create({ countryCode: 'US', levelKey: 'state', levelDepth: 1, name: 'California', slug: 'california' }),
    Category.create({ name: 'Software Engineering', slug: 'software-engineering', scope: 'JOBS' }),
    Skill.create({ name: 'TypeScript', normalizedName: 'typescript', slug: 'typescript' })
  ]);

  const [employerA, employerB] = await Employer.create([
    {
      userId: empUserA._id,
      companyName: 'Alpha Tech',
      slug: 'alpha-tech',
      description: 'Alpha Tech description',
      countryCode: 'IN',
      locationId: inState._id,
      industryCategoryId: category._id,
      verificationStatus: 'VERIFIED'
    },
    {
      userId: empUserB._id,
      companyName: 'Beta Corp',
      slug: 'beta-corp',
      description: 'Beta Corp description',
      countryCode: 'US',
      locationId: usState._id,
      industryCategoryId: category._id,
      verificationStatus: 'VERIFIED'
    }
  ]);

  await JobSeekerProfile.create({
    userId: candidateA._id,
    skillIds: [skill._id],
    qualifications: 'B.Tech Computer Science',
    experienceYears: 4,
    preferredCountries: ['IN'],
    preferredEmploymentTypes: ['FULL_TIME'],
    preferredWorkModes: ['REMOTE']
  });

  // 1. EXTERNAL job without externalApplyUrl must fail validation
  const badExternalRes = await request(app)
    .post('/api/v1/jobs/employer/mine')
    .set('Authorization', `Bearer ${empAToken}`)
    .send({
      title: 'Invalid External Job',
      description: '<p>Build and maintain production systems with modern TypeScript.</p>',
      categoryId: category._id.toString(),
      countryCode: 'IN',
      workMode: 'REMOTE',
      employmentType: 'FULL_TIME',
      applyMode: 'EXTERNAL'
    });
  assert.equal(badExternalRes.status, 400);

  // 2. Employer A creates an INTERNAL job (no externalApplyUrl required)
  const createInternalRes = await request(app)
    .post('/api/v1/jobs/employer/mine')
    .set('Authorization', `Bearer ${empAToken}`)
    .send({
      title: 'Senior TypeScript Engineer',
      description: '<p>Build internal platform systems and scalable APIs with TypeScript.</p>',
      categoryId: category._id.toString(),
      skillIds: [skill._id.toString()],
      countryCode: 'IN',
      workMode: 'REMOTE',
      employmentType: 'FULL_TIME',
      applyMode: 'INTERNAL',
      submitForReview: true
    });
  assert.equal(createInternalRes.status, 201);
  assert.equal(createInternalRes.body.data.job.applyMode, 'INTERNAL');
  assert.equal(createInternalRes.body.data.job.externalApplyUrl, null);
  const internalJobId = createInternalRes.body.data.job._id;
  const internalJobSlug = createInternalRes.body.data.job.slug;

  // Employer A creates a separate DRAFT job to test draft editing when PRIVATE is disabled later
  const createDraftRes = await request(app)
    .post('/api/v1/jobs/employer/mine')
    .set('Authorization', `Bearer ${empAToken}`)
    .send({
      title: 'Draft Backend Role',
      description: '<p>Draft role for backend services and distributed systems.</p>',
      categoryId: category._id.toString(),
      countryCode: 'IN',
      workMode: 'REMOTE',
      employmentType: 'FULL_TIME',
      applyMode: 'INTERNAL',
      submitForReview: false
    });
  assert.equal(createDraftRes.status, 201);
  const draftJobId = createDraftRes.body.data.job._id;

  // Verify source, Approve & Publish Employer A's INTERNAL job via Owner
  const verifyRes = await request(app)
    .post(`/api/v1/jobs/admin/${internalJobId}/status`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ action: 'VERIFY_SOURCE' });
  assert.equal(verifyRes.status, 200);

  const approveRes = await request(app)
    .post(`/api/v1/jobs/admin/${internalJobId}/status`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ action: 'APPROVE' });
  assert.equal(approveRes.status, 200);

  const publishRes = await request(app)
    .post(`/api/v1/jobs/admin/${internalJobId}/status`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ action: 'PUBLISH' });
  assert.equal(publishRes.status, 200);
  assert.equal(publishRes.body.data.job.publicationStatus, 'PUBLISHED');

  // Also create a published INTERNAL job for Employer B to test isolation
  const empBJob = await Job.create({
    employerId: employerB._id,
    createdBy: empUserB._id,
    companyName: employerB.companyName,
    title: 'Beta Internal Role',
    slug: 'beta-internal-role',
    description: '<p>Beta role description for internal applications.</p>',
    categoryId: category._id,
    countryCode: 'US',
    workMode: 'REMOTE',
    employmentType: 'FULL_TIME',
    applyMode: 'INTERNAL',
    publicationStatus: 'PUBLISHED',
    publishedAt: new Date()
  });

  await JobApplication.create({
    jobId: empBJob._id,
    employerId: employerB._id,
    userId: candidateB._id,
    applyMode: 'INTERNAL',
    status: 'SUBMITTED',
    coverNote: 'Beta applicant note',
    statusHistory: [{ status: 'SUBMITTED', actorId: candidateB._id, actorRole: 'CANDIDATE', at: new Date() }]
  });

  // 3. Non-candidate (Employer) cannot apply internally
  const empApplyRes = await request(app)
    .post(`/api/v1/jobs/detail/${internalJobSlug}/apply`)
    .set('Authorization', `Bearer ${empAToken}`)
    .send({ coverNote: 'Should be forbidden' });
  assert.equal(empApplyRes.status, 403);

  // 4. Candidate A submits INTERNAL application with coverNote
  const applyRes = await request(app)
    .post(`/api/v1/jobs/detail/${internalJobSlug}/apply`)
    .set('Authorization', `Bearer ${candAToken}`)
    .send({ coverNote: '4 years of TypeScript experience.' });
  assert.equal(applyRes.status, 201);
  assert.equal(applyRes.body.data.application.status, 'SUBMITTED');
  assert.equal(applyRes.body.data.application.applyMode, 'INTERNAL');
  assert.equal(applyRes.body.data.application.coverNote, '4 years of TypeScript experience.');
  const applicationId = applyRes.body.data.application._id;

  // 5. Duplicate INTERNAL application returns 409 ALREADY_APPLIED
  const dupApplyRes = await request(app)
    .post(`/api/v1/jobs/detail/${internalJobSlug}/apply`)
    .set('Authorization', `Bearer ${candAToken}`)
    .send({ coverNote: 'Second attempt' });
  assert.equal(dupApplyRes.status, 409);
  assert.equal(dupApplyRes.body.error.code, 'ALREADY_APPLIED');

  // 6. Employer A lists applicants (isolation: only sees Alpha Tech's applicant, not Beta Corp's)
  const listApplicantsRes = await request(app)
    .get('/api/v1/jobs/employer/applicants')
    .set('Authorization', `Bearer ${empAToken}`);
  assert.equal(listApplicantsRes.status, 200);
  assert.equal(listApplicantsRes.body.data.items.length, 1);
  assert.equal(listApplicantsRes.body.data.items[0]._id, applicationId);
  assert.equal(listApplicantsRes.body.data.items[0].userId.email, 'cand-a@test.com');
  assert.equal(listApplicantsRes.body.data.items[0].candidateProfile.experienceYears, 4);

  // Employer A's job listing includes applicantCount = 1
  const empJobsRes = await request(app)
    .get('/api/v1/jobs/employer/mine')
    .set('Authorization', `Bearer ${empAToken}`);
  assert.equal(empJobsRes.status, 200);
  const listedInternalJob = empJobsRes.body.data.items.find((j) => j._id === internalJobId);
  assert.equal(listedInternalJob.applicantCount, 1);

  // 7. Employer B cannot view or update Employer A's applicant
  const empBDetailRes = await request(app)
    .get(`/api/v1/jobs/employer/applicants/${applicationId}`)
    .set('Authorization', `Bearer ${empBToken}`);
  assert.equal(empBDetailRes.status, 403);

  const empBUpdateRes = await request(app)
    .patch(`/api/v1/jobs/employer/applicants/${applicationId}/status`)
    .set('Authorization', `Bearer ${empBToken}`)
    .send({ status: 'SHORTLISTED', employerNote: 'Unauthorized' });
  assert.equal(empBUpdateRes.status, 403);

  // 8. Employer A inspects detail and updates status to SHORTLISTED with private employerNote
  const detailRes = await request(app)
    .get(`/api/v1/jobs/employer/applicants/${applicationId}`)
    .set('Authorization', `Bearer ${empAToken}`);
  assert.equal(detailRes.status, 200);
  assert.equal(detailRes.body.data.application.statusHistory.length, 1);

  const updateStatusRes = await request(app)
    .patch(`/api/v1/jobs/employer/applicants/${applicationId}/status`)
    .set('Authorization', `Bearer ${empAToken}`)
    .send({
      status: 'SHORTLISTED',
      employerNote: 'Strong TypeScript background; schedule interview.',
      version: detailRes.body.data.application.__v
    });
  assert.equal(updateStatusRes.status, 200);
  assert.equal(updateStatusRes.body.data.application.status, 'SHORTLISTED');
  assert.equal(updateStatusRes.body.data.application.employerNote, 'Strong TypeScript background; schedule interview.');
  assert.equal(updateStatusRes.body.data.application.statusHistory.length, 2);

  // AuditLog recorded for status update
  const auditEntry = await AuditLog.findOne({
    action: 'PRIVATE_JOB_APPLICATION_STATUS_UPDATED',
    resourceId: applicationId
  }).lean();
  assert.ok(auditEntry);
  assert.equal(auditEntry.actorRole, 'EMPLOYER');

  // 9. Candidate's own application list reflects SHORTLISTED status but NEVER leaks employerNote or statusHistory
  const myAppsRes = await request(app)
    .get('/api/v1/jobs/applications/mine')
    .set('Authorization', `Bearer ${candAToken}`);
  assert.equal(myAppsRes.status, 200);
  assert.equal(myAppsRes.body.data.items.length, 1);
  assert.equal(myAppsRes.body.data.items[0].status, 'SHORTLISTED');
  assert.equal(myAppsRes.body.data.items[0].employerNote, undefined);
  assert.equal(myAppsRes.body.data.items[0].reviewedBy, undefined);
  assert.equal(myAppsRes.body.data.items[0].statusHistory, undefined);

  // 10. PRIVATE portal disabled behavior
  const disableRes = await request(app)
    .patch('/api/v1/owner/portals/PRIVATE/status')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ enabled: false, maintenanceMessage: 'Scheduled maintenance' });
  assert.equal(disableRes.status, 200);

  // New job creation blocked (503 PORTAL_DISABLED)
  const blockedCreateRes = await request(app)
    .post('/api/v1/jobs/employer/mine')
    .set('Authorization', `Bearer ${empAToken}`)
    .send({
      title: 'Blocked New Job',
      description: '<p>Blocked job posting while PRIVATE portal is disabled.</p>',
      categoryId: category._id.toString(),
      countryCode: 'IN',
      workMode: 'REMOTE',
      employmentType: 'FULL_TIME',
      applyMode: 'INTERNAL'
    });
  assert.equal(blockedCreateRes.status, 503);
  assert.equal(blockedCreateRes.body.error.code, 'PORTAL_DISABLED');

  // Draft edit WITHOUT submitForReview succeeds
  const editDraftRes = await request(app)
    .patch(`/api/v1/jobs/employer/mine/${draftJobId}`)
    .set('Authorization', `Bearer ${empAToken}`)
    .send({
      title: 'Draft Backend Role Updated',
      submitForReview: false
    });
  assert.equal(editDraftRes.status, 200);
  assert.equal(editDraftRes.body.data.job.title, 'Draft Backend Role Updated');

  // Draft edit WITH submitForReview: true is blocked (503 PORTAL_DISABLED)
  const submitDraftBlockedRes = await request(app)
    .patch(`/api/v1/jobs/employer/mine/${draftJobId}`)
    .set('Authorization', `Bearer ${empAToken}`)
    .send({
      submitForReview: true
    });
  assert.equal(submitDraftBlockedRes.status, 503);
  assert.equal(submitDraftBlockedRes.body.error.code, 'PORTAL_DISABLED');

  // Employer CAN still view applicants when PRIVATE portal is disabled
  const applicantsWhileDisabledRes = await request(app)
    .get('/api/v1/jobs/employer/applicants')
    .set('Authorization', `Bearer ${empAToken}`);
  assert.equal(applicantsWhileDisabledRes.status, 200);
  assert.equal(applicantsWhileDisabledRes.body.data.items.length, 1);

  // Candidate CANNOT submit new internal application while PRIVATE portal is disabled
  const candBToken = signAccessToken({ id: candidateB._id.toString(), roleCode: 'CANDIDATE' });
  const blockedApplyRes = await request(app)
    .post(`/api/v1/jobs/detail/${internalJobSlug}/apply`)
    .set('Authorization', `Bearer ${candBToken}`)
    .send({ coverNote: 'Should be blocked' });
  assert.equal(blockedApplyRes.status, 503);
  assert.equal(blockedApplyRes.body.error.code, 'PORTAL_DISABLED');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/gljobfinder_phase3_m4_imp_test?replicaSet=rs0';
process.env.JWT_ACCESS_SECRET = 'test-secret-key-with-more-than-32-characters-0123456789';

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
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
    Setting.deleteMany({})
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

test('Milestone 4 Improvements: Owner verification details, rich text sanitization, recommendations, and applications', async () => {
  const passwordHash = await hashPassword('StrongPass123!');

  const [owner, adminIN, employerUser, candidateA, candidateB] = await User.create([
    { email: 'owner@test.com', passwordHash, fullName: 'Owner', roleCode: 'OWNER' },
    {
      email: 'admin-in@test.com',
      passwordHash,
      fullName: 'Admin IN',
      roleCode: 'ADMIN',
      delegatedPermissions: ['jobs:read', 'jobs:moderate'],
      delegatedScope: { portals: ['PRIVATE'], countries: ['IN'] }
    },
    { email: 'emp@test.com', passwordHash, fullName: 'Employer Rep', roleCode: 'EMPLOYER' },
    { email: 'cand-a@test.com', passwordHash, fullName: 'Candidate A', roleCode: 'CANDIDATE' },
    { email: 'cand-b@test.com', passwordHash, fullName: 'Candidate B', roleCode: 'CANDIDATE' }
  ]);

  const ownerToken = signAccessToken({ id: owner._id.toString(), roleCode: 'OWNER' });
  const adminToken = signAccessToken({ id: adminIN._id.toString(), roleCode: 'ADMIN' });
  const empToken = signAccessToken({ id: employerUser._id.toString(), roleCode: 'EMPLOYER' });
  const candAToken = signAccessToken({ id: candidateA._id.toString(), roleCode: 'CANDIDATE' });
  const candBToken = signAccessToken({ id: candidateB._id.toString(), roleCode: 'CANDIDATE' });

  const stateIN = await Location.create({
    countryCode: 'IN',
    levelKey: 'state',
    levelDepth: 1,
    name: 'Karnataka',
    slug: 'karnataka',
    ancestorIds: []
  });
  const cityIN = await Location.create({
    countryCode: 'IN',
    levelKey: 'city',
    levelDepth: 2,
    name: 'Bengaluru',
    slug: 'bengaluru',
    parentId: stateIN._id,
    ancestorIds: [stateIN._id]
  });

  const [skillTS, skillNode] = await Skill.create([
    { name: 'TypeScript', normalizedName: 'typescript', slug: 'typescript' },
    { name: 'Node.js', normalizedName: 'nodejs', slug: 'node-js' }
  ]);
  const catEng = await Category.create({
    name: 'Engineering',
    slug: 'engineering',
    portalScope: ['PRIVATE']
  });

  // Create employer profile
  await request(app)
    .put('/api/v1/jobs/employer/profile')
    .set('Authorization', `Bearer ${empToken}`)
    .send({
      companyName: 'Acme Labs',
      countryCode: 'IN',
      locationId: cityIN._id.toString(),
      industryCategoryId: catEng._id.toString(),
      website: 'https://acme.example.com',
      contactEmail: 'jobs@acme.example.com',
      description: 'Cloud engineering firm'
    })
    .expect(200);

  // 1. Rich text sanitization & unsafe HTML rejection
  const scriptOnlyRes = await request(app)
    .post('/api/v1/jobs/employer/mine')
    .set('Authorization', `Bearer ${empToken}`)
    .send({
      title: 'Unsafe Job',
      description: '<script>alert(1)</script>',
      employmentType: 'FULL_TIME',
      workMode: 'REMOTE',
      countryCode: 'IN',
      applyMode: 'EXTERNAL',
      externalApplyUrl: 'https://acme.example.com/apply'
    });
  assert.equal(scriptOnlyRes.status, 400);

  const createdJobRes = await request(app)
    .post('/api/v1/jobs/employer/mine')
    .set('Authorization', `Bearer ${empToken}`)
    .send({
      title: 'Senior Fullstack Engineer',
      description:
        '<h2>Role Overview</h2><p>Build scalable <strong>TypeScript</strong> APIs.</p><script>alert("xss")</script><a href="javascript:alert(1)">BadLink</a><a href="https://acme.example.com/info">Docs</a>',
      responsibilities: '<ul><li>Design APIs</li></ul>',
      requirements: '<p onclick="evil()">3+ years Node.js</p>',
      qualifications: '<p>B.Tech in CS</p>',
      additionalInfo: '<p>Flexible hours</p>',
      employmentType: 'FULL_TIME',
      workMode: 'HYBRID',
      experienceMinYears: 2,
      experienceMaxYears: 6,
      skillIds: [skillTS._id.toString()],
      categoryId: catEng._id.toString(),
      countryCode: 'IN',
      locationIds: [cityIN._id.toString()],
      applyMode: 'EXTERNAL',
      externalApplyUrl: 'https://acme.example.com/apply/1',
      sourceName: 'Acme Careers',
      sourceUrl: 'https://acme.example.com/careers',
      submitForReview: true
    });
  assert.equal(createdJobRes.status, 201);
  const jobId = createdJobRes.body.data.job._id;
  const jobSlug = createdJobRes.body.data.job.slug;
  assert.ok(!createdJobRes.body.data.job.description.includes('<script>'));
  assert.ok(!createdJobRes.body.data.job.description.includes('javascript:'));
  assert.ok(createdJobRes.body.data.job.description.includes('<h2>Role Overview</h2>'));
  assert.ok(!createdJobRes.body.data.job.requirements.includes('onclick'));

  // 2. Owner & Admin Verification Details + Mandatory Rejection Reason
  // Unauthorized candidate blocked
  await request(app)
    .get(`/api/v1/jobs/admin/${jobId}`)
    .set('Authorization', `Bearer ${candAToken}`)
    .expect(403);

  // Admin without audit:read gets details without auditLogs
  const adminDetailRes = await request(app)
    .get(`/api/v1/jobs/admin/${jobId}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .expect(200);
  assert.equal(adminDetailRes.body.data.canReadAudit, false);
  assert.equal(adminDetailRes.body.data.auditLogs.length, 0);
  assert.equal(adminDetailRes.body.data.job.employerId.companyName, 'Acme Labs');
  assert.equal(adminDetailRes.body.data.job.employerId.userId.passwordHash, undefined);

  // Owner gets full details including auditLogs and location hierarchy ancestors
  const ownerDetailRes = await request(app)
    .get(`/api/v1/jobs/admin/${jobId}`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .expect(200);
  assert.equal(ownerDetailRes.body.data.canReadAudit, true);
  assert.ok(ownerDetailRes.body.data.auditLogs.length >= 1);
  assert.equal(ownerDetailRes.body.data.job.locationIds[0].ancestorIds[0].name, 'Karnataka');

  // Reject requires mandatory reason
  await request(app)
    .post(`/api/v1/jobs/admin/${jobId}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ action: 'REJECT' })
    .expect(400);

  // Verify & Approve by Admin, Publish strictly by Owner
  await request(app)
    .post(`/api/v1/jobs/admin/${jobId}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ action: 'VERIFY_SOURCE' })
    .expect(200);
  await request(app)
    .post(`/api/v1/jobs/admin/${jobId}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ action: 'APPROVE' })
    .expect(200);
  await request(app)
    .post(`/api/v1/jobs/admin/${jobId}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ action: 'PUBLISH' })
    .expect(403);
  await request(app)
    .post(`/api/v1/jobs/admin/${jobId}/status`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ action: 'PUBLISH' })
    .expect(200);

  // Create unpublished & expired jobs to verify exclusion from recommendations
  const empDoc = await Employer.findOne({ userId: employerUser._id });
  await Job.create([
    {
      title: 'Draft Excluded Job',
      slug: 'draft-excluded-job',
      employerId: empDoc._id,
      companyName: 'Acme Labs',
      description: '<p>Draft job that must not be recommended.</p>',
      employmentType: 'FULL_TIME',
      workMode: 'HYBRID',
      countryCode: 'IN',
      skillIds: [skillTS._id],
      publicationStatus: 'DRAFT',
      verificationStatus: 'PENDING',
      createdBy: employerUser._id
    },
    {
      title: 'Expired Excluded Job',
      slug: 'expired-excluded-job',
      employerId: empDoc._id,
      companyName: 'Acme Labs',
      description: '<p>Expired job that must not be recommended.</p>',
      employmentType: 'FULL_TIME',
      workMode: 'HYBRID',
      countryCode: 'IN',
      skillIds: [skillTS._id],
      publicationStatus: 'PUBLISHED',
      verificationStatus: 'VERIFIED',
      expiresAt: new Date(Date.now() - 86400000),
      createdBy: employerUser._id
    }
  ]);

  // 3. Recommendations: empty profile -> profileComplete: false
  const emptyRecRes = await request(app)
    .get('/api/v1/jobs/recommended')
    .set('Authorization', `Bearer ${candAToken}`)
    .expect(200);
  assert.equal(emptyRecRes.body.data.profileComplete, false);
  assert.equal(emptyRecRes.body.data.items.length, 0);

  // Save seeker profile with non-matching skill/country -> no-match state
  await request(app)
    .put('/api/v1/jobs/seeker/profile')
    .set('Authorization', `Bearer ${candAToken}`)
    .send({
      skillIds: [skillNode._id.toString()],
      preferredCountries: ['US']
    })
    .expect(200);

  const noMatchRes = await request(app)
    .get('/api/v1/jobs/recommended')
    .set('Authorization', `Bearer ${candAToken}`)
    .expect(200);
  assert.equal(noMatchRes.body.data.profileComplete, true);
  assert.equal(noMatchRes.body.data.items.length, 0);

  // Save matching skill & parent state location -> matches published job only
  await request(app)
    .put('/api/v1/jobs/seeker/profile')
    .set('Authorization', `Bearer ${candAToken}`)
    .send({
      skillIds: [skillTS._id.toString()],
      preferredCountries: ['IN'],
      preferredLocationIds: [stateIN._id.toString()],
      experienceYears: 4
    })
    .expect(200);

  const matchedRes = await request(app)
    .get('/api/v1/jobs/recommended')
    .set('Authorization', `Bearer ${candAToken}`)
    .expect(200);
  assert.equal(matchedRes.body.data.items.length, 1);
  assert.equal(matchedRes.body.data.items[0].job.slug, jobSlug);
  assert.ok(matchedRes.body.data.items[0].matchReasons.some((r) => r.includes('TypeScript')));

  // 4. Applications: external click -> APPLICATION_LINK_OPENED; internal apply -> SUBMITTED; user isolation
  const extClickRes = await request(app)
    .post(`/api/v1/jobs/detail/${jobSlug}/apply-click`)
    .set('Authorization', `Bearer ${candAToken}`)
    .expect(200);
  assert.equal(extClickRes.body.data.applicationStatus, 'APPLICATION_LINK_OPENED');

  const internalJob = await Job.create({
    title: 'Internal Apply Role',
    slug: 'internal-apply-role',
    employerId: empDoc._id,
    companyName: 'Acme Labs',
    description: '<p>Internal application test role description.</p>',
    employmentType: 'FULL_TIME',
    workMode: 'REMOTE',
    countryCode: 'IN',
    applyMode: 'INTERNAL',
    publicationStatus: 'PUBLISHED',
    verificationStatus: 'VERIFIED',
    publishedAt: new Date(),
    createdBy: employerUser._id
  });

  await request(app)
    .post(`/api/v1/jobs/detail/${internalJob.slug}/apply`)
    .set('Authorization', `Bearer ${candAToken}`)
    .send({ coverNote: 'Interested in this role' })
    .expect(201);

  const appsARes = await request(app)
    .get('/api/v1/jobs/applications/mine')
    .set('Authorization', `Bearer ${candAToken}`)
    .expect(200);
  assert.equal(appsARes.body.data.items.length, 2);
  const extApp = appsARes.body.data.items.find((a) => a.applyMode === 'EXTERNAL');
  const intApp = appsARes.body.data.items.find((a) => a.applyMode === 'INTERNAL');
  assert.equal(extApp.status, 'APPLICATION_LINK_OPENED');
  assert.equal(intApp.status, 'SUBMITTED');

  // Candidate B sees 0 applications (user isolation)
  const appsBRes = await request(app)
    .get('/api/v1/jobs/applications/mine')
    .set('Authorization', `Bearer ${candBToken}`)
    .expect(200);
  assert.equal(appsBRes.body.data.items.length, 0);
});

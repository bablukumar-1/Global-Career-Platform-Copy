import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/gljobfinder_phase8_od61_test?replicaSet=rs0';
process.env.JWT_ACCESS_SECRET = 'test-secret-key-with-more-than-32-characters-0123456789';

const { createApp } = await import('../src/app.js');
const { BlogPost } = await import('../src/models/blogPost.model.js');
const { Category } = await import('../src/models/category.model.js');
const { Employer } = await import('../src/models/employer.model.js');
const { Job } = await import('../src/models/job.model.js');
const { JobApplication } = await import('../src/models/jobApplication.model.js');
const { SupportInquiry } = await import('../src/models/supportInquiry.model.js');
const { User } = await import('../src/models/user.model.js');
const { hashPassword } = await import('../src/modules/auth/auth.service.js');
const { signAccessToken } = await import('../src/modules/auth/token.service.js');
const { ROLES } = await import('../src/modules/rbac/rbac.constants.js');

const TEST_DB_URI =
  process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/gljobfinder_phase8_od61_test?replicaSet=rs0';

test('Phase 8: Blog & Support Routes + OD-61 Screening Questions + OD-62 Source Attribution', async (t) => {
  await mongoose.connect(TEST_DB_URI);
  await mongoose.connection.dropDatabase();

  t.after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  await Promise.all([
    BlogPost.init(),
    Category.init(),
    Employer.init(),
    Job.init(),
    JobApplication.init(),
    SupportInquiry.init(),
    User.init()
  ]);

  const app = createApp();
  const passwordHash = await hashPassword('UserPass123!');

  const [owner, admin, employerUser1, employerUser2, candidate] = await User.create([
    { email: 'owner.od61@example.com', fullName: 'Owner OD61', roleCode: ROLES.OWNER, passwordHash, status: 'ACTIVE' },
    {
      email: 'admin.od61@example.com',
      fullName: 'Admin OD61',
      roleCode: ROLES.ADMIN,
      delegatedPermissions: ['jobs:read', 'jobs:moderate'],
      delegatedScope: { portals: ['PRIVATE'], countries: ['IN'] },
      passwordHash,
      status: 'ACTIVE'
    },
    { email: 'emp1.od61@example.com', fullName: 'Employer 1', roleCode: ROLES.EMPLOYER, passwordHash, status: 'ACTIVE' },
    { email: 'emp2.od61@example.com', fullName: 'Employer 2', roleCode: ROLES.EMPLOYER, passwordHash, status: 'ACTIVE' },
    { email: 'cand.od61@example.com', fullName: 'Candidate OD61', roleCode: ROLES.CANDIDATE, passwordHash, status: 'ACTIVE' }
  ]);

  const ownerToken = signAccessToken(owner);
  const adminToken = signAccessToken(admin);
  const emp1Token = signAccessToken(employerUser1);
  const emp2Token = signAccessToken(employerUser2);
  const candToken = signAccessToken(candidate);

  // 1. Career Blog public listing, category filter, slug, and draft/scheduled privacy
  const blogCat = await Category.create({
    name: 'Career Guides',
    slug: 'career-guides-od61',
    applicablePortals: ['BLOG'],
    isActive: true
  });
  await BlogPost.create([
    {
      title: 'Published Guide',
      slug: 'published-guide-od61',
      excerpt: 'Published excerpt for the career guide article.',
      contentHtml: '<p>Full published article content with plenty of detail for candidates.</p>',
      categoryId: blogCat._id,
      status: 'PUBLISHED',
      publishedAt: new Date(Date.now() - 60000),
      authorId: owner._id,
      createdBy: owner._id
    },
    {
      title: 'Draft Guide',
      slug: 'draft-guide-od61',
      excerpt: 'Hidden draft excerpt with sufficient length.',
      contentHtml: '<p>Draft content with sufficient length for validation.</p>',
      categoryId: blogCat._id,
      status: 'DRAFT',
      authorId: owner._id,
      createdBy: owner._id
    },
    {
      title: 'Due Scheduled Guide',
      slug: 'due-scheduled-guide-od61',
      excerpt: 'Due scheduled post excerpt with sufficient length.',
      contentHtml: '<p>Scheduled content promoted lazily when listed publicly.</p>',
      categoryId: blogCat._id,
      status: 'SCHEDULED',
      scheduledFor: new Date(Date.now() - 5000),
      authorId: owner._id,
      createdBy: owner._id
    }
  ]);

  const blogListRes = await request(app).get('/api/v1/blog/posts?page=1&limit=12');
  assert.equal(blogListRes.status, 200);
  const blogSlugs = blogListRes.body.data.items.map((p) => p.slug);
  assert.ok(blogSlugs.includes('published-guide-od61'));
  assert.ok(blogSlugs.includes('due-scheduled-guide-od61'));
  assert.equal(blogSlugs.includes('draft-guide-od61'), false);

  const blogSlugRes = await request(app).get('/api/v1/blog/posts/published-guide-od61');
  assert.equal(blogSlugRes.status, 200);
  const draftRes = await request(app).get('/api/v1/blog/posts/draft-guide-od61');
  assert.equal(draftRes.status, 404);

  // 2. Support inquiry honeypot & admin route protection
  const spamRes = await request(app).post('/api/v1/support/inquiries').send({
    name: 'Bot',
    email: 'bot@example.com',
    category: 'GENERAL_SUPPORT',
    subject: 'Spam test subject',
    message: 'Spam test message with enough length to pass min chars.',
    honeypot: 'http://spam.example.com'
  });
  assert.equal(spamRes.status, 400);

  const guestSupportRes = await request(app).get('/api/v1/support/admin/inquiries?page=1&limit=20');
  assert.equal(guestSupportRes.status, 401);
  const adminSupportRes = await request(app)
    .get('/api/v1/support/admin/inquiries?page=1&limit=20')
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(adminSupportRes.status, 200);

  // 3. Employer profiles
  await Employer.create([
    { userId: employerUser1._id, companyName: 'Emp One', slug: 'emp-one-od61', countryCode: 'IN', verificationStatus: 'VERIFIED' },
    { userId: employerUser2._id, companyName: 'Emp Two', slug: 'emp-two-od61', countryCode: 'IN', verificationStatus: 'VERIFIED' }
  ]);

  // 4. OD-62: Reject invalid sourceUrl protocol
  const badProtoRes = await request(app)
    .post('/api/v1/jobs/employer/mine')
    .set('Authorization', `Bearer ${emp1Token}`)
    .send({
      title: 'Backend Developer',
      description: '<p>Build robust backend services for global teams.</p>',
      employmentType: 'FULL_TIME',
      workMode: 'REMOTE',
      countryCode: 'IN',
      applyMode: 'INTERNAL',
      sourceName: 'Official Careers',
      sourceUrl: 'javascript:alert(1)'
    });
  assert.equal(badProtoRes.status, 400);

  // 5. OD-61: Reject screening questions on EXTERNAL job, > 5 questions, and sensitive questions
  const extSqRes = await request(app)
    .post('/api/v1/jobs/employer/mine')
    .set('Authorization', `Bearer ${emp1Token}`)
    .send({
      title: 'External Role',
      description: '<p>External role description with enough characters.</p>',
      employmentType: 'FULL_TIME',
      workMode: 'ONSITE',
      countryCode: 'IN',
      applyMode: 'EXTERNAL',
      externalApplyUrl: 'https://emp1.example.com/apply',
      screeningQuestions: [{ prompt: 'Years of Node.js?', type: 'TEXT', required: true }]
    });
  assert.equal(extSqRes.status, 400);

  const sensitiveSqRes = await request(app)
    .post('/api/v1/jobs/employer/mine')
    .set('Authorization', `Bearer ${emp1Token}`)
    .send({
      title: 'Sensitive Check Role',
      description: '<p>Role description with enough characters for validation.</p>',
      employmentType: 'FULL_TIME',
      workMode: 'REMOTE',
      countryCode: 'IN',
      applyMode: 'INTERNAL',
      screeningQuestions: [{ prompt: 'What is your religion and marital status?', type: 'TEXT', required: true }]
    });
  assert.equal(sensitiveSqRes.status, 400);
  assert.equal(sensitiveSqRes.body.error.code, 'SENSITIVE_SCREENING_QUESTION');

  // 6. Create valid INTERNAL job with sourceName/sourceUrl + TEXT, YES_NO, SINGLE_CHOICE questions
  const createJobRes = await request(app)
    .post('/api/v1/jobs/employer/mine')
    .set('Authorization', `Bearer ${emp1Token}`)
    .send({
      title: 'Full Stack Engineer',
      description: '<p>Build scalable Angular and Node.js applications for our users.</p>',
      employmentType: 'FULL_TIME',
      workMode: 'HYBRID',
      countryCode: 'IN',
      applyMode: 'INTERNAL',
      sourceName: 'Emp One Careers',
      sourceUrl: 'https://emp1.example.com/careers',
      screeningQuestions: [
        { prompt: '<b>Do you</b> have MongoDB experience?', type: 'YES_NO', required: true },
        { prompt: 'Preferred notice period', type: 'SINGLE_CHOICE', required: true, options: ['Immediate', '30 days'] },
        { prompt: 'Share a brief project highlight', type: 'TEXT', required: false }
      ],
      submitForReview: true
    });
  assert.equal(createJobRes.status, 201);
  const job = createJobRes.body.data.job;
  assert.equal(job.sourceName, 'Emp One Careers');
  assert.equal(job.sourceUrl, 'https://emp1.example.com/careers');
  assert.equal(job.screeningQuestions.length, 3);
  assert.equal(job.screeningQuestions[0].prompt.includes('<b>'), false);

  // Admin verify + approve, Owner publish
  await request(app)
    .post(`/api/v1/jobs/admin/${job._id}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ action: 'VERIFY_SOURCE' })
    .expect(200);
  await request(app)
    .post(`/api/v1/jobs/admin/${job._id}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ action: 'APPROVE' })
    .expect(200);
  await request(app)
    .post(`/api/v1/jobs/admin/${job._id}/status`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ action: 'PUBLISH' })
    .expect(200);

  // 7. Candidate missing required screening answer fails 400
  const missingAnsRes = await request(app)
    .post(`/api/v1/jobs/detail/${job.slug}/apply`)
    .set('Authorization', `Bearer ${candToken}`)
    .send({ coverNote: 'Applying without required answers' });
  assert.equal(missingAnsRes.status, 400);

  // 8. Candidate submits valid screening answers -> snapshot stored
  const q0 = job.screeningQuestions[0];
  const q1 = job.screeningQuestions[1];
  const q2 = job.screeningQuestions[2];
  const applyRes = await request(app)
    .post(`/api/v1/jobs/detail/${job.slug}/apply`)
    .set('Authorization', `Bearer ${candToken}`)
    .send({
      coverNote: 'Strong match for this role.',
      screeningAnswers: [
        { questionId: q0.questionId, answer: 'YES' },
        { questionId: q1.questionId, answer: '30 days' },
        { questionId: q2.questionId, answer: 'Built distributed search.' }
      ]
    });
  assert.equal(applyRes.status, 201);
  const appId = applyRes.body.data.application._id;
  assert.equal(applyRes.body.data.application.screeningAnswers.length, 3);
  assert.equal(applyRes.body.data.application.screeningAnswers[0].questionPrompt, q0.prompt);

  // Duplicate application rejected with 409
  const dupRes = await request(app)
    .post(`/api/v1/jobs/detail/${job.slug}/apply`)
    .set('Authorization', `Bearer ${candToken}`)
    .send({
      screeningAnswers: [
        { questionId: q0.questionId, answer: 'YES' },
        { questionId: q1.questionId, answer: '30 days' }
      ]
    });
  assert.equal(dupRes.status, 409);

  // Cross-employer access blocked (403)
  await request(app)
    .get(`/api/v1/jobs/employer/applicants/${appId}`)
    .set('Authorization', `Bearer ${emp2Token}`)
    .expect(403);

  // Owning employer sees screeningAnswers snapshot
  const ownerAppRes = await request(app)
    .get(`/api/v1/jobs/employer/applicants/${appId}`)
    .set('Authorization', `Bearer ${emp1Token}`)
    .expect(200);
  assert.equal(ownerAppRes.body.data.application.screeningAnswers.length, 3);
  assert.equal(ownerAppRes.body.data.application.screeningAnswers[1].answer, '30 days');

  // Employer live overview returns database-backed counts scoped strictly to emp1
  const empOverviewRes = await request(app)
    .get('/api/v1/jobs/employer/overview')
    .set('Authorization', `Bearer ${emp1Token}`)
    .expect(200);
  assert.equal(empOverviewRes.body.data.overview.activeJobs, 1);
  assert.equal(empOverviewRes.body.data.overview.totalJobs, 1);
  assert.equal(empOverviewRes.body.data.overview.totalApplicants, 1);
  assert.equal(empOverviewRes.body.data.overview.newApplicants, 1);
  assert.equal(empOverviewRes.body.data.overview.shortlistedApplicants, 0);

  // Candidate cannot access employer overview
  await request(app)
    .get('/api/v1/jobs/employer/overview')
    .set('Authorization', `Bearer ${candToken}`)
    .expect(403);
});

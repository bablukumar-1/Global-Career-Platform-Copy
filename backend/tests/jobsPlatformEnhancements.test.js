import assert from 'node:assert/strict';
import test, { after, before, beforeEach } from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/gljobfinder_enhancements_test?replicaSet=rs0';
process.env.JWT_ACCESS_SECRET = 'test-secret-key-with-more-than-32-characters-0123456789';

const { createApp } = await import('../src/app.js');
const { User } = await import('../src/models/user.model.js');
const { Employer } = await import('../src/models/employer.model.js');
const { Job } = await import('../src/models/job.model.js');
const { LikedJob } = await import('../src/models/likedJob.model.js');
const { Skill } = await import('../src/models/skill.model.js');
const { Notification } = await import('../src/models/notification.model.js');
const { AuditLog } = await import('../src/models/auditLog.model.js');
const { hashPassword } = await import('../src/modules/auth/auth.service.js');
const { signAccessToken } = await import('../src/modules/auth/token.service.js');
const { ROLES } = await import('../src/modules/rbac/rbac.constants.js');

const app = createApp({ rateLimitConfig: { loginMax: 100, authMax: 200 } });

let ownerToken = '';
let scopedAdminToken = '';
let otherAdminToken = '';
let candidateToken = '';
let candidateId = '';

before(async () => {
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  await Promise.all([
    User.syncIndexes(),
    Employer.syncIndexes(),
    Job.syncIndexes(),
    LikedJob.syncIndexes(),
    Skill.syncIndexes()
  ]);
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Employer.deleteMany({}),
    Job.deleteMany({}),
    LikedJob.deleteMany({}),
    Skill.deleteMany({}),
    Notification.deleteMany({})
  ]);
  await AuditLog.collection.deleteMany({});

  const passwordHash = await hashPassword('StrongPass!123');
  const [owner, scopedAdmin, otherAdmin, candidate] = await User.create([
    {
      fullName: 'Owner User',
      email: 'owner@example.test',
      passwordHash,
      roleCode: ROLES.OWNER,
      countryCode: 'IN',
      status: 'ACTIVE',
      isEmailVerified: true
    },
    {
      fullName: 'Scoped Admin IN',
      email: 'admin-in@example.test',
      passwordHash,
      roleCode: ROLES.ADMIN,
      countryCode: 'IN',
      delegatedPermissions: ['jobs:read', 'jobs:moderate'],
      delegatedScope: { portals: ['PRIVATE'], countries: ['IN'] },
      status: 'ACTIVE',
      isEmailVerified: true
    },
    {
      fullName: 'Read-Only Admin US',
      email: 'admin-us@example.test',
      passwordHash,
      roleCode: ROLES.ADMIN,
      countryCode: 'US',
      delegatedPermissions: ['jobs:read'],
      delegatedScope: { portals: ['PRIVATE'], countries: ['US'] },
      status: 'ACTIVE',
      isEmailVerified: true
    },
    {
      fullName: 'Candidate User',
      email: 'candidate@example.test',
      passwordHash,
      roleCode: ROLES.CANDIDATE,
      countryCode: 'IN',
      status: 'ACTIVE',
      isEmailVerified: true
    }
  ]);

  ownerToken = signAccessToken({ id: owner._id.toString(), roleCode: ROLES.OWNER, countryCode: 'IN' });
  scopedAdminToken = signAccessToken({ id: scopedAdmin._id.toString(), roleCode: ROLES.ADMIN, countryCode: 'IN' });
  otherAdminToken = signAccessToken({ id: otherAdmin._id.toString(), roleCode: ROLES.ADMIN, countryCode: 'US' });
  candidateToken = signAccessToken({ id: candidate._id.toString(), roleCode: ROLES.CANDIDATE, countryCode: 'IN' });
  candidateId = candidate._id.toString();
});

after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.connection.close();
});

test('Employer registration creates pending verification profile, appears in Owner/Admin queue, and enforces RBAC & notifications', async () => {
  const regRes = await request(app).post('/api/v1/auth/register').send({
    email: 'new-employer@example.test',
    password: 'StrongPassword123',
    fullName: 'Sunrise Tech Pvt Ltd',
    role: 'EMPLOYER',
    countryCode: 'IN'
  });

  assert.equal(regRes.status, 201);
  assert.equal(regRes.body.data.accessToken, undefined);
  assert.equal(regRes.body.data.user.roleCode, 'EMPLOYER');

  const empLoginRes = await request(app).post('/api/v1/auth/login').send({
    email: 'new-employer@example.test',
    password: 'StrongPassword123'
  });
  assert.equal(empLoginRes.status, 200);
  const employerToken = empLoginRes.body.data.accessToken;

  // Owner sees newly registered Employer in PENDING verification queue
  const ownerQueueRes = await request(app)
    .get('/api/v1/jobs/admin/employers?verificationStatus=PENDING')
    .set('Authorization', `Bearer ${ownerToken}`);
  assert.equal(ownerQueueRes.status, 200);
  assert.equal(ownerQueueRes.body.data.items.length, 1);
  const employerId = ownerQueueRes.body.data.items[0]._id;
  assert.equal(ownerQueueRes.body.data.items[0].verificationStatus, 'PENDING');

  // Read-only US Admin must NOT approve IN employer (403)
  const unauthorizedRes = await request(app)
    .post(`/api/v1/jobs/admin/employers/${employerId}/verify`)
    .set('Authorization', `Bearer ${otherAdminToken}`)
    .send({ action: 'APPROVE' });
  assert.equal(unauthorizedRes.status, 403);

  // Scoped IN Admin with jobs:moderate can Request More Info
  const infoRes = await request(app)
    .post(`/api/v1/jobs/admin/employers/${employerId}/verify`)
    .set('Authorization', `Bearer ${scopedAdminToken}`)
    .send({ action: 'REQUEST_INFO', note: 'Please add company website URL.' });
  assert.equal(infoRes.status, 200);
  assert.equal(infoRes.body.data.employer.verificationStatus, 'MORE_INFO_REQUIRED');

  // Owner approves Employer
  const approveRes = await request(app)
    .post(`/api/v1/jobs/admin/employers/${employerId}/verify`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ action: 'APPROVE', note: 'Verified company.' });
  assert.equal(approveRes.status, 200);
  assert.equal(approveRes.body.data.employer.verificationStatus, 'VERIFIED');

  // Employer received notification
  const notifCount = await Notification.countDocuments({
    userId: regRes.body.data.user.id,
    type: 'EMPLOYER_VERIFIED'
  });
  assert.equal(notifCount, 1);

  // Employer posts job with salaryPeriod, salaryVisible=false, stateRegion, city, workLocation
  const jobCreateRes = await request(app)
    .post('/api/v1/jobs/employer/mine')
    .set('Authorization', `Bearer ${employerToken}`)
    .send({
      title: 'Senior Java Engineer',
      description: '<ul><li><p>Develop and maintain enterprise applications using Java</p></li></ul>',
      employmentType: 'FULL_TIME',
      workMode: 'HYBRID',
      countryCode: 'IN',
      stateRegion: 'Karnataka',
      city: 'Bengaluru',
      workLocation: 'Outer Ring Road Tech Park',
      salaryMin: 150000,
      salaryMax: 220000,
      salaryCurrency: 'INR',
      salaryPeriod: 'MONTHLY',
      salaryVisible: false,
      applyMode: 'INTERNAL',
      submitForReview: true
    });
  assert.equal(jobCreateRes.status, 201);
  assert.equal(jobCreateRes.body.data.job.city, 'Bengaluru');
  assert.equal(jobCreateRes.body.data.job.salaryPeriod, 'MONTHLY');
});

test('Like/Unlike Private Jobs, salary visibility masking, and What/Where autocomplete work safely', async () => {
  const empUser = await User.create({
    fullName: 'Emp Two',
    email: 'emp2@example.test',
    passwordHash: await hashPassword('StrongPass!123'),
    roleCode: ROLES.EMPLOYER,
    countryCode: 'IN',
    status: 'ACTIVE'
  });
  const emp = await Employer.create({
    userId: empUser._id,
    companyName: 'CloudNine Systems',
    slug: 'cloudnine-systems',
    countryCode: 'IN',
    verificationStatus: 'VERIFIED'
  });
  const skill = await Skill.create({ name: 'Java', normalizedName: 'java', slug: 'java', isActive: true, isDeleted: false });

  const job = await Job.create({
    title: 'Java Platform Lead',
    slug: 'java-platform-lead-1',
    employerId: emp._id,
    companyName: emp.companyName,
    description: '<p>Enterprise Java engineering role.</p>',
    employmentType: 'FULL_TIME',
    workMode: 'ONSITE',
    countryCode: 'IN',
    stateRegion: 'Maharashtra',
    city: 'Pune',
    workLocation: 'Hinjewadi Phase 2',
    salaryMin: 2000000,
    salaryMax: 2800000,
    salaryCurrency: 'INR',
    salaryPeriod: 'YEARLY',
    salaryVisible: false,
    skillIds: [skill._id],
    applyMode: 'INTERNAL',
    verificationStatus: 'VERIFIED',
    publicationStatus: 'PUBLISHED',
    publishedAt: new Date(),
    createdBy: empUser._id
  });

  // Public detail masks hidden salary
  const pubDetail = await request(app).get(`/api/v1/jobs/detail/${job.slug}`);
  assert.equal(pubDetail.status, 200);
  assert.equal(pubDetail.body.data.job.salaryMin, null);
  assert.equal(pubDetail.body.data.job.city, 'Pune');

  // Guest cannot like
  const guestLike = await request(app).post(`/api/v1/jobs/${job._id}/like`).send({});
  assert.equal(guestLike.status, 401);

  // Authenticated candidate likes (idempotent / no duplicates)
  const like1 = await request(app)
    .post(`/api/v1/jobs/${job._id}/like`)
    .set('Authorization', `Bearer ${candidateToken}`)
    .send({});
  assert.equal(like1.status, 200);
  assert.equal(like1.body.data.liked, true);

  const like2 = await request(app)
    .post(`/api/v1/jobs/${job._id}/like`)
    .set('Authorization', `Bearer ${candidateToken}`)
    .send({});
  assert.equal(like2.status, 200);

  const likedCount = await LikedJob.countDocuments({ userId: candidateId, jobId: job._id, isDeleted: false });
  assert.equal(likedCount, 1);

  const myLiked = await request(app)
    .get('/api/v1/jobs/liked/mine')
    .set('Authorization', `Bearer ${candidateToken}`);
  assert.equal(myLiked.status, 200);
  assert.equal(myLiked.body.data.items.length, 1);

  // Autocomplete What & Where
  const whatRes = await request(app).get('/api/v1/jobs/autocomplete?type=what&q=Java');
  assert.equal(whatRes.status, 200);
  assert.ok(whatRes.body.data.items.some((i) => i.value.includes('Java')));

  const whereRes = await request(app).get('/api/v1/jobs/autocomplete?type=where&q=Pune');
  assert.equal(whereRes.status, 200);
  assert.ok(whereRes.body.data.items.some((i) => i.value === 'Pune'));

  // Non-CANDIDATE roles (OWNER, EMPLOYER) cannot apply or like jobs
  const emp2Login = await request(app).post('/api/v1/auth/login').send({
    email: 'emp2@example.test',
    password: 'StrongPass!123'
  });
  const emp2Token = emp2Login.body.data.accessToken;
  for (const roleTok of [ownerToken, emp2Token]) {
    const applyForbidden = await request(app)
      .post(`/api/v1/jobs/detail/${job.slug}/apply`)
      .set('Authorization', `Bearer ${roleTok}`)
      .send({});
    assert.equal(applyForbidden.status, 403);

    const likeForbidden = await request(app)
      .post(`/api/v1/jobs/${job._id}/like`)
      .set('Authorization', `Bearer ${roleTok}`)
      .send({});
    assert.equal(likeForbidden.status, 403);
  }
});

test('Owner-only system-status endpoint and public applyMode/relevance/experience filters', async () => {
  // 1. Owner-only system status access control
  const guestStatus = await request(app).get('/api/v1/owner/system-status');
  assert.equal(guestStatus.status, 401);

  const candStatus = await request(app)
    .get('/api/v1/owner/system-status')
    .set('Authorization', `Bearer ${candidateToken}`);
  assert.equal(candStatus.status, 403);

  const adminStatus = await request(app)
    .get('/api/v1/owner/system-status')
    .set('Authorization', `Bearer ${scopedAdminToken}`);
  assert.equal(adminStatus.status, 403);

  const ownerStatus = await request(app)
    .get('/api/v1/owner/system-status')
    .set('Authorization', `Bearer ${ownerToken}`);
  assert.equal(ownerStatus.status, 200);
  assert.equal(ownerStatus.body.data.database.connected, true);
  assert.equal(ownerStatus.body.data.status, 'ok');

  // 2. Experience validation + applyMode=INTERNAL + sort=relevance
  const empPasswordHash = await hashPassword('StrongPass!123');
  const empUser = await User.create({
    fullName: 'Exp Employer',
    email: 'exp-emp@example.test',
    passwordHash: empPasswordHash,
    roleCode: ROLES.EMPLOYER,
    countryCode: 'IN',
    status: 'ACTIVE',
    isEmailVerified: true
  });
  const empToken = signAccessToken({ id: empUser._id.toString(), roleCode: ROLES.EMPLOYER, countryCode: 'IN' });
  const empProfile = await Employer.create({
    userId: empUser._id,
    companyName: 'Exp Tech Ltd',
    slug: 'exp-tech-ltd',
    countryCode: 'IN',
    verificationStatus: 'VERIFIED'
  });

  const invalidExp = await request(app)
    .post('/api/v1/jobs/employer/mine')
    .set('Authorization', `Bearer ${empToken}`)
    .send({
      title: 'Invalid Exp Role',
      description: 'At least twenty characters long description for validation.',
      employmentType: 'FULL_TIME',
      workMode: 'HYBRID',
      countryCode: 'IN',
      experienceMinYears: 5,
      experienceMaxYears: 2,
      applyMode: 'INTERNAL'
    });
  assert.equal(invalidExp.status, 400);

  await Job.create([
    {
      employerId: empProfile._id,
      createdBy: empUser._id,
      companyName: 'Exp Tech Ltd',
      title: 'Internal Fresher Role',
      slug: 'internal-fresher-role',
      description: 'Entry level role with internal easy apply.',
      employmentType: 'FULL_TIME',
      workMode: 'REMOTE',
      countryCode: 'IN',
      experienceMinYears: 0,
      experienceMaxYears: 2,
      applyMode: 'INTERNAL',
      publicationStatus: 'PUBLISHED',
      verificationStatus: 'VERIFIED',
      publishedAt: new Date()
    },
    {
      employerId: empProfile._id,
      createdBy: empUser._id,
      companyName: 'Exp Tech Ltd',
      title: 'External Senior Role',
      slug: 'external-senior-role',
      description: 'Senior role with external apply link.',
      employmentType: 'FULL_TIME',
      workMode: 'ONSITE',
      countryCode: 'IN',
      experienceMinYears: 5,
      experienceMaxYears: 10,
      applyMode: 'EXTERNAL',
      externalApplyUrl: 'https://example.com/apply',
      publicationStatus: 'PUBLISHED',
      verificationStatus: 'VERIFIED',
      publishedAt: new Date()
    }
  ]);

  const easyApplyRes = await request(app).get('/api/v1/jobs?applyMode=INTERNAL&sort=relevance&experienceYears=1');
  assert.equal(easyApplyRes.status, 200);
  assert.equal(easyApplyRes.body.data.items.length, 1);
  assert.equal(easyApplyRes.body.data.items[0].slug, 'internal-fresher-role');
});

test('Public jobs pagination returns 10+10+10+6 for 36 jobs with zero duplicates and accurate filtered counts', async () => {
  const empPasswordHash = await hashPassword('StrongPass!123');
  const empUser = await User.create({
    fullName: 'Pag Employer',
    email: 'pag-emp@example.test',
    passwordHash: empPasswordHash,
    roleCode: ROLES.EMPLOYER,
    countryCode: 'IN',
    status: 'ACTIVE',
    isEmailVerified: true
  });
  const empProfile = await Employer.create({
    userId: empUser._id,
    companyName: 'Pagination Tech',
    slug: 'pagination-tech',
    countryCode: 'IN',
    verificationStatus: 'VERIFIED'
  });

  const sharedPublishedAt = new Date('2026-12-10T10:00:00.000Z');
  const docs = Array.from({ length: 36 }, (_, idx) => ({
    employerId: empProfile._id,
    createdBy: empUser._id,
    companyName: 'Pagination Tech',
    title: `Paginated Role ${idx + 1}`,
    slug: `paginated-role-${idx + 1}`,
    description: 'Role created for deterministic pagination verification.',
    employmentType: 'FULL_TIME',
    workMode: idx < 12 ? 'REMOTE' : 'HYBRID',
    countryCode: 'IN',
    experienceMinYears: 1,
    experienceMaxYears: 3,
    applyMode: 'INTERNAL',
    publicationStatus: 'PUBLISHED',
    verificationStatus: 'VERIFIED',
    publishedAt: sharedPublishedAt
  }));
  await Job.create(docs);

  const p1 = await request(app).get('/api/v1/jobs?page=1&limit=10');
  const p2 = await request(app).get('/api/v1/jobs?page=2&limit=10');
  const p3 = await request(app).get('/api/v1/jobs?page=3&limit=10');
  const p4 = await request(app).get('/api/v1/jobs?page=4&limit=10');

  assert.equal(p1.status, 200);
  assert.equal(p1.body.data.items.length, 10);
  assert.equal(p2.body.data.items.length, 10);
  assert.equal(p3.body.data.items.length, 10);
  assert.equal(p4.body.data.items.length, 6);
  assert.equal(p1.body.meta.total, 36);
  assert.equal(p1.body.meta.totalPages, 4);

  const allIds = [
    ...p1.body.data.items.map((j) => j._id),
    ...p2.body.data.items.map((j) => j._id),
    ...p3.body.data.items.map((j) => j._id),
    ...p4.body.data.items.map((j) => j._id)
  ];
  assert.equal(allIds.length, 36);
  assert.equal(new Set(allIds).size, 36);

  const remoteP1 = await request(app).get('/api/v1/jobs?workMode=REMOTE&page=1&limit=10');
  const remoteP2 = await request(app).get('/api/v1/jobs?workMode=REMOTE&page=2&limit=10');
  assert.equal(remoteP1.body.meta.total, 12);
  assert.equal(remoteP1.body.meta.totalPages, 2);
  assert.equal(remoteP1.body.data.items.length, 10);
  assert.equal(remoteP2.body.data.items.length, 2);
});

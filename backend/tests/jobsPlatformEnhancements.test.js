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
  assert.ok(regRes.body.data.accessToken);
  assert.equal(regRes.body.data.user.roleCode, 'EMPLOYER');
  const employerToken = regRes.body.data.accessToken;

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
});

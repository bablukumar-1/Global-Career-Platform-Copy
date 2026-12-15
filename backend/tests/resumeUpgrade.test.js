import assert from 'node:assert/strict';
import test, { after, before, beforeEach } from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/gljobfinder_resume_upgrade_test?replicaSet=rs0';
process.env.JWT_ACCESS_SECRET = 'test-secret-key-with-more-than-32-characters-0123456789';

const { createApp } = await import('../src/app.js');
const { User } = await import('../src/models/user.model.js');
const { Resume } = await import('../src/models/resume.model.js');
const { AuditLog } = await import('../src/models/auditLog.model.js');
const { hashPassword } = await import('../src/modules/auth/auth.service.js');
const { signAccessToken } = await import('../src/modules/auth/token.service.js');
const { ROLES } = await import('../src/modules/rbac/rbac.constants.js');

const app = createApp({ rateLimitConfig: { loginMax: 100, authMax: 200 } });

let userOneToken = '';
let userTwoToken = '';

before(async () => {
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  await Promise.all([User.syncIndexes(), Resume.syncIndexes()]);
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Resume.deleteMany({})
  ]);
  await AuditLog.collection.deleteMany({});

  const passwordHash = await hashPassword('StrongPass!123');
  const [u1, u2] = await User.create([
    {
      fullName: 'Resume User One',
      email: 'resume1@example.test',
      passwordHash,
      roleCode: ROLES.CANDIDATE,
      countryCode: 'IN',
      accountStatus: 'ACTIVE',
      isEmailVerified: true
    },
    {
      fullName: 'Resume User Two',
      email: 'resume2@example.test',
      passwordHash,
      roleCode: ROLES.CANDIDATE,
      countryCode: 'IN',
      accountStatus: 'ACTIVE',
      isEmailVerified: true
    }
  ]);

  userOneToken = signAccessToken({
    id: u1._id.toString(),
    roleCode: ROLES.CANDIDATE,
    countryCode: 'IN'
  });
  userTwoToken = signAccessToken({
    id: u2._id.toString(),
    roleCode: ROLES.CANDIDATE,
    countryCode: 'IN'
  });
});

after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.connection.close();
});

test('Resume Upgrade: create with extended fields, duplicate, enforce ownership, and reject non-HTTPS URLs', async () => {
  const badUrlRes = await request(app)
    .post('/api/v1/tools/resumes')
    .set('Authorization', `Bearer ${userOneToken}`)
    .send({
      title: 'Invalid Link Resume',
      templateKey: 'ATS_FRIENDLY',
      personalInfo: {
        fullName: 'Resume User One',
        githubUrl: 'http://insecure.example.com/user'
      }
    });
  assert.equal(badUrlRes.status, 400);

  const createRes = await request(app)
    .post('/api/v1/tools/resumes')
    .set('Authorization', `Bearer ${userOneToken}`)
    .send({
      title: 'Full-Stack Portfolio Resume',
      templateKey: 'TWO_COLUMN',
      personalInfo: {
        fullName: 'Resume User One',
        headline: 'Full-Stack Engineer',
        email: 'resume1@example.test',
        country: 'India',
        locationLabel: 'Bengaluru',
        githubUrl: 'https://github.com/resumeuser1',
        linkedinUrl: 'https://linkedin.com/in/resumeuser1',
        otherLinks: [{ label: 'Docs', url: 'https://docs.example.com' }]
      },
      summary: 'Experienced engineer building scalable web platforms.',
      experience: [
        {
          company: 'Acme Tech',
          role: 'Senior Engineer',
          startDate: '2022-01',
          endDate: 'Present',
          isCurrent: true,
          highlights: 'Led API architecture.',
          achievements: 'Reduced p95 latency by 35%.'
        }
      ],
      projects: [
        {
          name: 'Career Hub',
          summary: 'Job search platform.',
          technologies: ['Angular', 'Node.js'],
          githubUrl: 'https://github.com/resumeuser1/career-hub',
          demoUrl: 'https://career-hub.example.com'
        }
      ],
      certificationItems: [
        {
          name: 'MongoDB Associate',
          issuer: 'MongoDB',
          issueDate: '2025',
          credentialUrl: 'https://verify.example.com/cert-1'
        }
      ],
      customSections: [{ id: 'c1', title: 'Talks', items: ['Node.js Performance 2025'] }],
      designSettings: {
        primaryColor: '#0369a1',
        headingColor: '#0f172a',
        textColor: '#334155',
        fontFamily: 'NUNITO_SANS',
        fontSize: 'STANDARD',
        lineSpacing: 'NORMAL',
        showPhoto: false
      }
    });

  assert.equal(createRes.status, 201);
  const created = createRes.body.data.resume;
  assert.equal(created.templateKey, 'TWO_COLUMN');
  assert.equal(created.personalInfo.githubUrl, 'https://github.com/resumeuser1');
  assert.equal(created.projects[0].technologies.length, 2);

  // Duplicate owned resume
  const dupRes = await request(app)
    .post(`/api/v1/tools/resumes/${created._id}/duplicate`)
    .set('Authorization', `Bearer ${userOneToken}`)
    .send({});
  assert.equal(dupRes.status, 201);
  assert.equal(dupRes.body.data.resume.title, 'Full-Stack Portfolio Resume (Copy)');
  assert.equal(dupRes.body.data.resume.isDefault, false);

  // Cross-user access must be blocked with 404
  const crossGet = await request(app)
    .get(`/api/v1/tools/resumes/${created._id}`)
    .set('Authorization', `Bearer ${userTwoToken}`);
  assert.equal(crossGet.status, 404);

  const crossDup = await request(app)
    .post(`/api/v1/tools/resumes/${created._id}/duplicate`)
    .set('Authorization', `Bearer ${userTwoToken}`)
    .send({});
  assert.equal(crossDup.status, 404);

  const crossDel = await request(app)
    .delete(`/api/v1/tools/resumes/${created._id}`)
    .set('Authorization', `Bearer ${userTwoToken}`);
  assert.equal(crossDel.status, 404);
});

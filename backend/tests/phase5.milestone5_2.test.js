import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/gljobfinder_phase5_2_test?replicaSet=rs0';
process.env.JWT_ACCESS_SECRET = 'test-secret-key-with-more-than-32-characters-0123456789';

const { createApp } = await import('../src/app.js');
const { Resume } = await import('../src/models/resume.model.js');
const { User } = await import('../src/models/user.model.js');
const { hashPassword } = await import('../src/modules/auth/auth.service.js');
const { signAccessToken } = await import('../src/modules/auth/token.service.js');
const { ROLES } = await import('../src/modules/rbac/rbac.constants.js');

const TEST_DB_URI =
  process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/gljobfinder_phase5_2_test?replicaSet=rs0';

async function createUserAndToken(payload) {
  const passwordHash = await hashPassword('UserPass123!');
  const user = await User.create({ ...payload, passwordHash, status: 'ACTIVE' });
  return {
    token: signAccessToken({ id: user._id.toString(), roleCode: user.roleCode }),
    user: { id: user._id.toString(), ...user.toObject() }
  };
}

test('Phase 5.2: Structured Resume Builder CRUD, 5-Resume Cap, Unique Default & OD-13 Portal Gating', async (t) => {
  await mongoose.connect(TEST_DB_URI);
  await mongoose.connection.dropDatabase();

  t.after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  const app = createApp();
  await Resume.init();

  const { token: ownerToken } = await createUserAndToken({
    email: 'owner.p52@example.com',
    fullName: 'Owner P52',
    roleCode: ROLES.OWNER,
    countryCode: 'IN'
  });
  const { token: u1Token } = await createUserAndToken({
    email: 'u1.p52@example.com',
    fullName: 'User One P52',
    roleCode: ROLES.CANDIDATE,
    countryCode: 'IN'
  });
  const { token: u2Token } = await createUserAndToken({
    email: 'u2.p52@example.com',
    fullName: 'User Two P52',
    roleCode: ROLES.CANDIDATE,
    countryCode: 'IN'
  });

  const basePayload = (n) => ({
    title: `Resume ${n}`,
    templateKey: 'CLASSIC',
    personalInfo: { fullName: 'Aarav Sharma', headline: 'Backend Engineer', portfolioUrl: 'https://aarav.dev' },
    skills: ['Node.js', 'MongoDB']
  });

  // Reject unsafe http:// portfolioUrl
  const badUrl = await request(app)
    .post('/api/v1/tools/resumes')
    .set('Authorization', `Bearer ${u1Token}`)
    .send({ ...basePayload(0), personalInfo: { fullName: 'Aarav', portfolioUrl: 'http://unsafe.test' } });
  assert.equal(badUrl.status, 400);

  // Create 5 resumes (cap = 5)
  const ids = [];
  for (let i = 1; i <= 5; i++) {
    const res = await request(app)
      .post('/api/v1/tools/resumes')
      .set('Authorization', `Bearer ${u1Token}`)
      .send(basePayload(i));
    assert.equal(res.status, 201);
    ids.push(res.body.data.resume._id);
  }

  // 6th resume rejected with 409 RESUME_LIMIT_REACHED
  const sixth = await request(app)
    .post('/api/v1/tools/resumes')
    .set('Authorization', `Bearer ${u1Token}`)
    .send(basePayload(6));
  assert.equal(sixth.status, 409);

  // Cross-user isolation -> 404
  const crossGet = await request(app)
    .get(`/api/v1/tools/resumes/${ids[0]}`)
    .set('Authorization', `Bearer ${u2Token}`);
  assert.equal(crossGet.status, 404);

  // Atomic default switching
  const defRes = await request(app)
    .patch(`/api/v1/tools/resumes/${ids[2]}/default`)
    .set('Authorization', `Bearer ${u1Token}`);
  assert.equal(defRes.status, 200);
  assert.equal(defRes.body.data.resume.isDefault, true);
  const defaultCount = await Resume.countDocuments({ isDefault: true, isDeleted: false });
  assert.equal(defaultCount, 1);

  // OD-13: Disable TOOLS -> 503 PORTAL_DISABLED
  await request(app)
    .patch('/api/v1/owner/portals/TOOLS/status')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ enabled: false });

  const disabledTools = await request(app)
    .get('/api/v1/tools/resumes')
    .set('Authorization', `Bearer ${u1Token}`);
  assert.equal(disabledTools.status, 503);
  assert.equal(disabledTools.body.error.code, 'PORTAL_DISABLED');
});

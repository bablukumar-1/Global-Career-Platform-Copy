import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/gljobfinder_phase4_6_test?replicaSet=rs0';
process.env.JWT_ACCESS_SECRET = 'test-secret-key-with-more-than-32-characters-0123456789';

const { createApp } = await import('../src/app.js');
const { Category } = await import('../src/models/category.model.js');
const { FreelanceProject } = await import('../src/models/freelanceProject.model.js');
const { FreelancerProfile } = await import('../src/models/freelancerProfile.model.js');
const { User } = await import('../src/models/user.model.js');
const { hashPassword } = await import('../src/modules/auth/auth.service.js');
const { signAccessToken } = await import('../src/modules/auth/token.service.js');
const { ROLES } = await import('../src/modules/rbac/rbac.constants.js');

const TEST_DB_URI =
  process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/gljobfinder_phase4_6_test?replicaSet=rs0';

async function createUserAndToken(payload) {
  const passwordHash = await hashPassword('UserPass123!');
  const user = await User.create({ ...payload, passwordHash, status: 'ACTIVE' });
  return {
    token: signAccessToken({ id: user._id.toString(), roleCode: user.roleCode }),
    user: { id: user._id.toString(), ...user.toObject() }
  };
}

test('Phase 4.6: Saved FREELANCE_PROJECT, Global Search & Alerts Integration (OD-38, OD-39, OD-13, OD-18)', async (t) => {
  await mongoose.connect(TEST_DB_URI);
  await mongoose.connection.dropDatabase();

  t.after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  const app = createApp();
  const { token: ownerToken } = await createUserAndToken({
    email: 'owner.p46@example.com',
    fullName: 'Owner P46',
    roleCode: ROLES.OWNER,
    countryCode: 'IN'
  });
  const { token: userToken } = await createUserAndToken({
    email: 'cand.p46@example.com',
    fullName: 'Candidate P46',
    roleCode: ROLES.CANDIDATE,
    countryCode: 'IN'
  });
  const { user: clientUser } = await createUserAndToken({
    email: 'client.p46@example.com',
    fullName: 'Client P46',
    phone: '+919900112233',
    roleCode: ROLES.CLIENT,
    countryCode: 'IN'
  });
  const { user: flUser } = await createUserAndToken({
    email: 'fl.p46@example.com',
    fullName: 'Freelancer P46',
    roleCode: ROLES.FREELANCER,
    countryCode: 'IN'
  });

  const cat = await Category.create({
    name: 'Cloud Architecture P46',
    slug: 'cloud-arch-p46',
    portalScope: ['FREELANCE'],
    isActive: true
  });

  const openProject = await FreelanceProject.create({
    clientId: clientUser.id,
    title: 'Kubernetes Cluster Migration',
    slug: 'k8s-migration-p46',
    description: 'Migrate production workloads to Kubernetes with zero downtime and full observability.',
    categoryId: cat._id,
    countryCode: 'IN',
    currency: 'USD',
    budgetMin: 2000,
    budgetMax: 5000,
    moderationStatus: 'APPROVED',
    projectStatus: 'OPEN',
    publishedAt: new Date()
  });

  await FreelanceProject.create({
    clientId: clientUser.id,
    title: 'Hidden Draft Kubernetes',
    slug: 'draft-k8s-p46',
    description: 'This draft project must never appear in search or saved items.',
    categoryId: cat._id,
    countryCode: 'IN',
    currency: 'USD',
    budgetMin: 1000,
    budgetMax: 2000,
    moderationStatus: 'DRAFT',
    projectStatus: 'OPEN'
  });

  await FreelancerProfile.create({
    userId: flUser.id,
    username: 'k8sexpert',
    displayName: 'Vikram Cloud',
    headline: 'Kubernetes & DevOps Architect',
    countryCode: 'IN',
    bio: 'Specialized in Kubernetes migrations and CI/CD automation.',
    categoryIds: [cat._id],
    isComplete: true,
    isPublic: true,
    moderationStatus: 'APPROVED'
  });

  // 1. OD-38: Save & List FREELANCE_PROJECT
  const saveRes = await request(app)
    .post('/api/v1/saved-items')
    .set('Authorization', `Bearer ${userToken}`)
    .send({ itemType: 'FREELANCE_PROJECT', itemId: openProject._id.toString() });
  assert.equal(saveRes.status, 201);

  const listSaved = await request(app)
    .get('/api/v1/saved-items?itemType=FREELANCE_PROJECT')
    .set('Authorization', `Bearer ${userToken}`);
  assert.equal(listSaved.status, 200);
  assert.equal(listSaved.body.data.items.length, 1);
  assert.equal(listSaved.body.data.items[0].itemType, 'FREELANCE_PROJECT');

  // 2. OD-39: Global Search includes approved FreelanceProject & FreelancerProfile, excludes drafts/contact
  const searchRes = await request(app).get('/api/v1/search?portal=FREELANCE&q=Kubernetes');
  assert.equal(searchRes.status, 200);
  assert.equal(searchRes.body.data.items.length, 2);
  assert.equal(JSON.stringify(searchRes.body).includes('Hidden Draft Kubernetes'), false);
  assert.equal(JSON.stringify(searchRes.body).includes('client.p46@example.com'), false);

  // 3. Alerts Hub & Ticker include FREELANCE
  const tickerRes = await request(app).get('/api/v1/alerts/ticker');
  assert.equal(tickerRes.status, 200);
  assert.equal(tickerRes.body.data.items.some((i) => i.portal === 'FREELANCE'), true);

  const hubRes = await request(app).get('/api/v1/alerts/hub?portal=FREELANCE');
  assert.equal(hubRes.status, 200);
  assert.equal(hubRes.body.data.items.length, 1);

  // 4. OD-13: Disable FREELANCE -> 503 on filtered Search/Alerts/Saved, preserved on re-enable
  await request(app)
    .patch('/api/v1/owner/portals/FREELANCE/status')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ enabled: false });

  const disabledSearch = await request(app).get('/api/v1/search?portal=FREELANCE');
  assert.equal(disabledSearch.status, 503);
  assert.equal(disabledSearch.body.error.code, 'PORTAL_DISABLED');

  const disabledSaved = await request(app)
    .get('/api/v1/saved-items?itemType=FREELANCE_PROJECT')
    .set('Authorization', `Bearer ${userToken}`);
  assert.equal(disabledSaved.status, 503);

  const disabledHub = await request(app).get('/api/v1/alerts/hub?portal=FREELANCE');
  assert.equal(disabledHub.status, 503);

  await request(app)
    .patch('/api/v1/owner/portals/FREELANCE/status')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ enabled: true });

  const restoredSaved = await request(app)
    .get('/api/v1/saved-items?itemType=FREELANCE_PROJECT')
    .set('Authorization', `Bearer ${userToken}`);
  assert.equal(restoredSaved.status, 200);
  assert.equal(restoredSaved.body.data.items.length, 1);
});

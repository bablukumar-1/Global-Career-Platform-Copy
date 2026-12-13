import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/gljobfinder_phase4_7_test?replicaSet=rs0';
process.env.JWT_ACCESS_SECRET = 'test-secret-key-with-more-than-32-characters-0123456789';

const { createApp } = await import('../src/app.js');
const { Category } = await import('../src/models/category.model.js');
const { ClientProfile } = await import('../src/models/clientProfile.model.js');
const { FreelanceProject } = await import('../src/models/freelanceProject.model.js');
const { FreelancerProfile } = await import('../src/models/freelancerProfile.model.js');
const { User } = await import('../src/models/user.model.js');
const { hashPassword } = await import('../src/modules/auth/auth.service.js');
const { signAccessToken } = await import('../src/modules/auth/token.service.js');
const { ROLES } = await import('../src/modules/rbac/rbac.constants.js');

const TEST_DB_URI =
  process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/gljobfinder_phase4_7_test?replicaSet=rs0';

async function createUserAndToken(payload) {
  const passwordHash = await hashPassword('UserPass123!');
  const user = await User.create({ ...payload, passwordHash, status: 'ACTIVE' });
  return {
    token: signAccessToken({ id: user._id.toString(), roleCode: user.roleCode }),
    user: { id: user._id.toString(), ...user.toObject() }
  };
}

test('Phase 4.7: Freelancer/Client Overview Dashboards, Public Client Summary & Owner Live Overview Freelance Metrics', async (t) => {
  await mongoose.connect(TEST_DB_URI);
  await mongoose.connection.dropDatabase();

  t.after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  const app = createApp();
  const { token: ownerToken } = await createUserAndToken({
    email: 'owner.p47@example.com',
    fullName: 'Owner P47',
    roleCode: ROLES.OWNER,
    countryCode: 'IN'
  });
  const { token: adminToken } = await createUserAndToken({
    email: 'admin.p47@example.com',
    fullName: 'Admin P47',
    roleCode: ROLES.ADMIN,
    countryCode: 'IN',
    delegatedPermissions: ['freelance:read']
  });
  const { token: clientToken, user: clientUser } = await createUserAndToken({
    email: 'client.p47@example.com',
    fullName: 'Client P47',
    phone: '+919911223344',
    roleCode: ROLES.CLIENT,
    countryCode: 'IN'
  });
  const { token: flToken, user: flUser } = await createUserAndToken({
    email: 'fl.p47@example.com',
    fullName: 'Freelancer P47',
    roleCode: ROLES.FREELANCER,
    countryCode: 'IN'
  });

  const cat = await Category.create({
    name: 'AI & ML P47',
    slug: 'ai-ml-p47',
    portalScope: ['FREELANCE'],
    isActive: true
  });

  const clientProf = await ClientProfile.create({
    userId: clientUser.id,
    displayName: 'Global Client Corp',
    clientType: 'COMPANY',
    companyName: 'Global Client Corp',
    countryCode: 'IN',
    completedProjectsCount: 4,
    ratingAverage: 4.8,
    ratingCount: 4
  });

  await FreelancerProfile.create({
    userId: flUser.id,
    username: 'flp47',
    displayName: 'Freelancer P47',
    headline: 'ML Engineer',
    countryCode: 'IN',
    bio: 'Production ML pipelines and evaluations.',
    isComplete: true,
    isPublic: true,
    moderationStatus: 'APPROVED',
    completedProjectsCount: 2,
    ratingAverage: 4.9,
    ratingCount: 2
  });

  await FreelanceProject.create({
    clientId: clientUser.id,
    clientProfileId: clientProf._id,
    title: 'LLM Evaluation Harness',
    slug: 'llm-eval-p47',
    description: 'Build an automated evaluation harness for multi-step reasoning models.',
    categoryId: cat._id,
    countryCode: 'IN',
    currency: 'USD',
    budgetMin: 1500,
    budgetMax: 3000,
    moderationStatus: 'APPROVED',
    projectStatus: 'OPEN',
    publishedAt: new Date()
  });

  await FreelanceProject.create({
    clientId: clientUser.id,
    clientProfileId: clientProf._id,
    acceptedFreelancerId: flUser.id,
    title: 'Completed Dashboard Project',
    slug: 'completed-dash-p47',
    description: 'Completed project used to verify pending review counter on dashboard.',
    categoryId: cat._id,
    countryCode: 'IN',
    currency: 'USD',
    budgetMin: 1000,
    budgetMax: 2000,
    moderationStatus: 'APPROVED',
    projectStatus: 'COMPLETED',
    completedAt: new Date()
  });

  // 1. OD-40: Public Project Detail shows Client credibility without email/phone (OD-18)
  const pubDetail = await request(app).get('/api/v1/freelance/projects/llm-eval-p47');
  assert.equal(pubDetail.status, 200);
  assert.equal(pubDetail.body.data.project.clientSummary.completedProjectsCount, 4);
  assert.equal(pubDetail.body.data.project.clientSummary.ratingAverage, 4.8);
  assert.equal(pubDetail.body.data.project.clientSummary.ratingCount, 4);
  assert.equal(JSON.stringify(pubDetail.body).includes('client.p47@example.com'), false);
  assert.equal(JSON.stringify(pubDetail.body).includes('+919911223344'), false);

  // 2. OD-41: Freelancer & Client Overview APIs (role-isolated)
  const flOverview = await request(app)
    .get('/api/v1/freelance/freelancer/overview')
    .set('Authorization', `Bearer ${flToken}`);
  assert.equal(flOverview.status, 200);
  assert.equal(flOverview.body.data.profile.username, 'flp47');
  assert.equal(flOverview.body.data.pendingReviews.length, 1);

  const clientOverview = await request(app)
    .get('/api/v1/freelance/client/overview')
    .set('Authorization', `Bearer ${clientToken}`);
  assert.equal(clientOverview.status, 200);
  assert.equal(clientOverview.body.data.projects.byStatus.OPEN, 1);
  assert.equal(clientOverview.body.data.projects.byStatus.COMPLETED, 1);
  assert.equal(clientOverview.body.data.pendingReviews.length, 1);

  const crossRole = await request(app)
    .get('/api/v1/freelance/client/overview')
    .set('Authorization', `Bearer ${flToken}`);
  assert.equal(crossRole.status, 403);

  // 3. OD-12: Owner Overview includes Freelance live metrics; ADMIN gets 403
  const adminOverview = await request(app)
    .get('/api/v1/owner/overview')
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(adminOverview.status, 403);

  const ownerOverview = await request(app)
    .get('/api/v1/owner/overview')
    .set('Authorization', `Bearer ${ownerToken}`);
  assert.equal(ownerOverview.status, 200);
  assert.equal(ownerOverview.body.data.freelance.profiles.APPROVED, 1);
  assert.equal(ownerOverview.body.data.freelance.projects.total, 2);
  assert.equal(ownerOverview.body.data.freelance.projects.byStatus.OPEN, 1);
  assert.equal(ownerOverview.body.data.portalMetrics.some((p) => p.portal === 'FREELANCE'), true);
});

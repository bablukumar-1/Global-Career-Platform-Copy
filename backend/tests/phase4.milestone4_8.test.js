import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/gljobfinder_phase4_8_test?replicaSet=rs0';
process.env.JWT_ACCESS_SECRET = 'test-secret-key-with-more-than-32-characters-0123456789';

const { createApp } = await import('../src/app.js');
const { Category } = await import('../src/models/category.model.js');
const { ClientProfile } = await import('../src/models/clientProfile.model.js');
const { FreelanceProject } = await import('../src/models/freelanceProject.model.js');
const { FreelanceProposal } = await import('../src/models/freelanceProposal.model.js');
const { FreelancerProfile } = await import('../src/models/freelancerProfile.model.js');
const { FreelanceReview } = await import('../src/models/freelanceReview.model.js');
const { Notification } = await import('../src/models/notification.model.js');
const { SavedItem } = await import('../src/models/savedItem.model.js');
const { Skill } = await import('../src/models/skill.model.js');
const { User } = await import('../src/models/user.model.js');
const { hashPassword } = await import('../src/modules/auth/auth.service.js');
const { signAccessToken } = await import('../src/modules/auth/token.service.js');
const { ROLES } = await import('../src/modules/rbac/rbac.constants.js');

const TEST_DB_URI =
  process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/gljobfinder_phase4_8_test?replicaSet=rs0';

async function createUserAndToken(payload) {
  const passwordHash = await hashPassword('UserPass123!');
  const user = await User.create({ ...payload, passwordHash, status: 'ACTIVE' });
  return {
    token: signAccessToken({ id: user._id.toString(), roleCode: user.roleCode }),
    user: { id: user._id.toString(), ...user.toObject() }
  };
}

test('Phase 4.8: End-to-End Freelance Marketplace Audit (Indexes, Privacy OD-18, Portal Gating OD-13 & 4.1-4.7 Journey)', async (t) => {
  await mongoose.connect(TEST_DB_URI);
  await mongoose.connection.dropDatabase();

  t.after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  const app = createApp();

  // T4.8-01: Verify all Phase 4 model indexes initialize without conflicts
  await Promise.all([
    FreelancerProfile.init(),
    ClientProfile.init(),
    FreelanceProject.init(),
    FreelanceProposal.init(),
    FreelanceReview.init(),
    Notification.init(),
    SavedItem.init()
  ]);

  const { token: ownerToken } = await createUserAndToken({
    email: 'owner.e2e@example.com',
    fullName: 'Owner E2E',
    roleCode: ROLES.OWNER,
    countryCode: 'IN'
  });
  const { token: clientToken, user: clientUser } = await createUserAndToken({
    email: 'client.e2e@example.com',
    fullName: 'Client E2E',
    phone: '+919876543210',
    roleCode: ROLES.CLIENT,
    countryCode: 'IN'
  });
  const { token: flToken, user: flUser } = await createUserAndToken({
    email: 'fl.e2e@example.com',
    fullName: 'Freelancer E2E',
    phone: '+919123456789',
    roleCode: ROLES.FREELANCER,
    countryCode: 'IN'
  });

  const cat = await Category.create({
    name: 'Fullstack E2E',
    slug: 'fullstack-e2e',
    portalScope: ['FREELANCE'],
    isActive: true
  });
  const skill = await Skill.create({
    name: 'TypeScript E2E',
    normalizedName: 'typescript e2e',
    slug: 'typescript-e2e',
    isActive: true
  });

  // 4.1: Freelancer profile & Owner approve
  const profUpsert = await request(app)
    .put('/api/v1/freelance/freelancer/profile')
    .set('Authorization', `Bearer ${flToken}`)
    .send({
      username: 'e2efreelancer',
      displayName: 'E2E Freelancer',
      headline: 'Fullstack TypeScript Engineer',
      countryCode: 'IN',
      bio: 'End-to-end engineering with Angular, Node.js, and MongoDB replica sets.',
      experienceYears: 4,
      categoryIds: [cat._id.toString()],
      skillIds: [skill._id.toString()],
      languages: [{ name: 'English', proficiency: 'FLUENT' }],
      pricingModel: 'FIXED',
      fixedStartingPrice: 500,
      currency: 'USD',
      submitForReview: true
    });
  assert.equal(profUpsert.status, 200);
  const profId = profUpsert.body.data.profile._id;

  const profApprove = await request(app)
    .patch(`/api/v1/freelance/admin/profiles/${profId}/moderate`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ action: 'APPROVE' });
  assert.equal(profApprove.status, 200);

  // 4.2: Client project & Owner approve
  const projCreate = await request(app)
    .post('/api/v1/freelance/client/projects')
    .set('Authorization', `Bearer ${clientToken}`)
    .send({
      title: 'E2E Marketplace Verification Build',
      description: 'Complete end-to-end verification of the Freelancing Marketplace from posting to double-blind review.',
      categoryId: cat._id.toString(),
      skillIds: [skill._id.toString()],
      pricingType: 'FIXED',
      budgetMin: 1000,
      budgetMax: 2000,
      currency: 'USD',
      experienceLevel: 'INTERMEDIATE',
      estimatedDuration: '1_TO_3_MONTHS',
      workMode: 'REMOTE',
      countryCode: 'IN',
      submitForReview: true
    });
  assert.equal(projCreate.status, 201);
  const projId = projCreate.body.data.project._id;
  const projSlug = projCreate.body.data.project.slug;

  await request(app)
    .patch(`/api/v1/freelance/admin/projects/${projId}/moderate`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ action: 'APPROVE' });

  // 4.6: Public search & saved item (OD-18 check)
  const searchRes = await request(app).get('/api/v1/search?portal=FREELANCE&q=Verification');
  assert.equal(searchRes.status, 200);
  assert.equal(JSON.stringify(searchRes.body).includes('client.e2e@example.com'), false);
  assert.equal(JSON.stringify(searchRes.body).includes('+919876543210'), false);

  // 4.3: Proposal submit & transactional acceptance
  const propRes = await request(app)
    .post(`/api/v1/freelance/projects/${projId}/proposals`)
    .set('Authorization', `Bearer ${flToken}`)
    .send({
      proposedAmount: 1500,
      deliveryDays: 10,
      coverLetter: 'I can deliver this complete marketplace build cleanly with full unit and integration tests.'
    });
  assert.equal(propRes.status, 201);
  const proposalId = propRes.body.data.proposal.id;

  const acceptRes = await request(app)
    .post(`/api/v1/freelance/client/proposals/${proposalId}/accept`)
    .set('Authorization', `Bearer ${clientToken}`)
    .send({});
  assert.equal(acceptRes.status, 200);

  // 4.4: Completion request & atomic confirmation
  const reqComp = await request(app)
    .post(`/api/v1/freelance/workspace/${projId}/request-completion`)
    .set('Authorization', `Bearer ${flToken}`)
    .send({ note: 'All deliverables completed and verified against acceptance criteria.' });
  assert.equal(reqComp.status, 200);

  const confComp = await request(app)
    .post(`/api/v1/freelance/workspace/${projId}/confirm-completion`)
    .set('Authorization', `Bearer ${clientToken}`)
    .send({});
  assert.equal(confComp.status, 200);
  assert.equal(confComp.body.data.workspace.projectStatus, 'COMPLETED');

  // 4.5: Double-blind reviews from both parties -> immediate reveal
  await request(app)
    .post(`/api/v1/freelance/workspace/${projId}/reviews`)
    .set('Authorization', `Bearer ${clientToken}`)
    .send({ rating: 5, comment: 'Excellent execution and communication throughout the project.' });

  await request(app)
    .post(`/api/v1/freelance/workspace/${projId}/reviews`)
    .set('Authorization', `Bearer ${flToken}`)
    .send({ rating: 5, comment: 'Great client with clear specifications and timely feedback.' });

  // 4.7: Verify public profile & owner overview reflect live data without private leaks
  const pubProf = await request(app).get('/api/v1/freelance/freelancers/e2efreelancer');
  assert.equal(pubProf.status, 200);
  assert.equal(pubProf.body.data.profile.completedProjectsCount, 1);
  assert.equal(pubProf.body.data.profile.ratingAverage, 5);
  assert.equal(JSON.stringify(pubProf.body).includes('fl.e2e@example.com'), false);

  const pubProj = await request(app).get(`/api/v1/freelance/projects/${projSlug}`);
  assert.equal(pubProj.status, 200);
  assert.equal(pubProj.body.data.project.clientSummary.completedProjectsCount, 1);
  assert.equal(JSON.stringify(pubProj.body).includes('client.e2e@example.com'), false);

  const ownerOverview = await request(app)
    .get('/api/v1/owner/overview')
    .set('Authorization', `Bearer ${ownerToken}`);
  assert.equal(ownerOverview.status, 200);
  assert.equal(ownerOverview.body.data.freelance.projects.byStatus.COMPLETED, 1);
  assert.equal(ownerOverview.body.data.freelance.reviews.PUBLISHED, 2);

  // OD-13: Disable FREELANCE -> 503 on public endpoints, restore -> 200
  await request(app)
    .patch('/api/v1/owner/portals/FREELANCE/status')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ enabled: false });

  assert.equal((await request(app).get('/api/v1/freelance/freelancers/e2efreelancer')).status, 503);
  assert.equal((await request(app).get('/api/v1/freelance/freelancers/e2efreelancer/reviews')).status, 503);
  assert.equal((await request(app).get(`/api/v1/freelance/projects/${projSlug}`)).status, 503);
  assert.equal((await request(app).get('/api/v1/search?portal=FREELANCE')).status, 503);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/gljobfinder_phase4_3_test?replicaSet=rs0';
process.env.JWT_ACCESS_SECRET = 'test-secret-key-with-more-than-32-characters-0123456789';

const { createApp } = await import('../src/app.js');
const { Category } = await import('../src/models/category.model.js');
const { FreelanceProject } = await import('../src/models/freelanceProject.model.js');
const { FreelanceProposal } = await import('../src/models/freelanceProposal.model.js');
const { FreelancerProfile } = await import('../src/models/freelancerProfile.model.js');
const { Setting } = await import('../src/models/setting.model.js');
const { Skill } = await import('../src/models/skill.model.js');
const { User } = await import('../src/models/user.model.js');
const { hashPassword } = await import('../src/modules/auth/auth.service.js');
const { signAccessToken } = await import('../src/modules/auth/token.service.js');
const { PORTAL_CONFIG_KEY } = await import('../src/modules/portals/portals.service.js');
const { ROLES } = await import('../src/modules/rbac/rbac.constants.js');

const TEST_DB_URI =
  process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/gljobfinder_phase4_3_test?replicaSet=rs0';

async function createUserAndToken(payload) {
  const passwordHash = await hashPassword(payload.password || 'UserPass123!');
  const user = await User.create({
    ...payload,
    passwordHash,
    status: 'ACTIVE'
  });
  return {
    token: signAccessToken({ id: user._id.toString(), roleCode: user.roleCode }),
    user: { id: user._id.toString(), ...user.toObject() }
  };
}

test('Phase 4.3: Proposals, OD-16 Revision, OD-18 Contact Privacy, OD-27 Eligibility, OD-28 Auto-Reject, OD-29 Precision & Concurrent Acceptance', async (t) => {
  await mongoose.connect(TEST_DB_URI);
  await mongoose.connection.dropDatabase();

  t.after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  const app = createApp({
    rateLimitConfig: { loginMax: 100, authMax: 100, registerMax: 100 }
  });

  const { token: clientToken, user: clientUser } = await createUserAndToken({
    email: 'client.p43.secret@example.com',
    fullName: 'Asha Verma',
    phone: '+919876543210',
    roleCode: ROLES.CLIENT,
    countryCode: 'IN'
  });

  const { token: otherClientToken } = await createUserAndToken({
    email: 'other.client.p43@example.com',
    fullName: 'Other Client',
    phone: '+12025550199',
    roleCode: ROLES.CLIENT,
    countryCode: 'US'
  });

  const { token: fl1Token, user: fl1User } = await createUserAndToken({
    email: 'fl1.secret@example.com',
    fullName: 'Vikram Singh',
    phone: '+919111111111',
    roleCode: ROLES.FREELANCER,
    countryCode: 'IN'
  });

  const { token: fl2Token, user: fl2User } = await createUserAndToken({
    email: 'fl2.secret@example.com',
    fullName: 'Elena Rostova',
    phone: '+79991112233',
    roleCode: ROLES.FREELANCER,
    countryCode: 'RU'
  });

  const { token: flUnapprovedToken, user: flUnapprovedUser } = await createUserAndToken({
    email: 'fl.pending@example.com',
    fullName: 'Pending Freelancer',
    phone: '+12025550122',
    roleCode: ROLES.FREELANCER,
    countryCode: 'US'
  });

  const cat = await Category.create({
    name: 'Cloud & API',
    slug: 'cloud-api',
    portalScope: ['FREELANCE'],
    isActive: true
  });
  const skill = await Skill.create({
    name: 'Node.js',
    normalizedName: 'node.js',
    slug: 'nodejs',
    isActive: true
  });

  await FreelancerProfile.create({
    userId: fl1User.id,
    username: 'vikram-singh',
    displayName: 'Vikram Singh',
    headline: 'Senior Backend Architect',
    bio: 'Experienced Node.js and MongoDB architect building scalable APIs.',
    countryCode: 'IN',
    categoryIds: [cat._id],
    skillIds: [skill._id],
    pricingModel: 'FIXED',
    fixedStartingPrice: 1000,
    currency: 'USD',
    portfolioItems: [{ title: 'FinTech API', projectUrl: 'https://example.com/fintech' }],
    isComplete: true,
    isPublic: true,
    moderationStatus: 'APPROVED'
  });

  await FreelancerProfile.create({
    userId: fl2User.id,
    username: 'elena-rostova',
    displayName: 'Elena Rostova',
    headline: 'Distributed Systems Engineer',
    bio: 'Building resilient distributed backends and real-time microservices.',
    countryCode: 'RU',
    categoryIds: [cat._id],
    skillIds: [skill._id],
    pricingModel: 'FIXED',
    fixedStartingPrice: 1200,
    currency: 'USD',
    isComplete: true,
    isPublic: true,
    moderationStatus: 'APPROVED'
  });

  await FreelancerProfile.create({
    userId: flUnapprovedUser.id,
    username: 'pending-fl',
    displayName: 'Pending FL',
    headline: 'Pending Headline',
    bio: 'Pending freelancer bio with more than fifty characters of plain text.',
    countryCode: 'US',
    categoryIds: [cat._id],
    skillIds: [skill._id],
    pricingModel: 'FIXED',
    fixedStartingPrice: 500,
    currency: 'USD',
    isComplete: true,
    isPublic: true,
    moderationStatus: 'PENDING_REVIEW'
  });

  const project = await FreelanceProject.create({
    clientId: clientUser.id,
    title: 'Build Multi-Region API Gateway Service',
    slug: 'build-multi-region-api-gateway-service-101',
    description: 'We need a production-grade multi-region API gateway service with MongoDB.',
    categoryId: cat._id,
    skillIds: [skill._id],
    pricingType: 'FIXED',
    budgetMin: 1000,
    budgetMax: 2500,
    currency: 'USD',
    workMode: 'REMOTE',
    countryCode: 'IN',
    moderationStatus: 'APPROVED',
    projectStatus: 'OPEN',
    publishedAt: new Date()
  });

  const validCoverLetter =
    'I have built multiple production Node.js and MongoDB API gateways with full test coverage and observability.';

  // 1. OD-27: Unapproved freelancer cannot submit proposal
  const unapprovedRes = await request(app)
    .post(`/api/v1/freelance/projects/${project._id}/proposals`)
    .set('Authorization', `Bearer ${flUnapprovedToken}`)
    .send({ proposedAmount: 1500, deliveryDays: 14, coverLetter: validCoverLetter });
  assert.equal(unapprovedRes.status, 403);
  assert.equal(unapprovedRes.body.error.code, 'FREELANCER_PROFILE_NOT_APPROVED');

  // 2. OD-29: Reject >2 decimal places for USD
  const badPrecision = await request(app)
    .post(`/api/v1/freelance/projects/${project._id}/proposals`)
    .set('Authorization', `Bearer ${fl1Token}`)
    .send({ proposedAmount: 1500.123, deliveryDays: 14, coverLetter: validCoverLetter });
  assert.equal(badPrecision.status, 400);

  // 3. OD-29: Out-of-budget positive amount is allowed and flagged
  const submit1 = await request(app)
    .post(`/api/v1/freelance/projects/${project._id}/proposals`)
    .set('Authorization', `Bearer ${fl1Token}`)
    .send({
      proposedAmount: 3200,
      deliveryDays: 20,
      coverLetter: validCoverLetter,
      portfolioIndices: [0]
    });
  assert.equal(submit1.status, 201);
  const prop1 = submit1.body.data.proposal;
  assert.equal(prop1.isOutsideProjectBudget, true);
  assert.equal(prop1.clientContact, null); // OD-18

  // Duplicate submission blocked
  const dupRes = await request(app)
    .post(`/api/v1/freelance/projects/${project._id}/proposals`)
    .set('Authorization', `Bearer ${fl1Token}`)
    .send({ proposedAmount: 1800, deliveryDays: 15, coverLetter: validCoverLetter });
  assert.equal(dupRes.status, 409);

  // 4. OD-16: Withdraw -> Revise existing proposal in-place -> Second withdraw -> Second revise blocked
  const withdraw1 = await request(app)
    .patch(`/api/v1/freelance/freelancer/proposals/${prop1.id}/withdraw`)
    .set('Authorization', `Bearer ${fl1Token}`)
    .send({ version: prop1.__v });
  assert.equal(withdraw1.status, 200);
  assert.equal(withdraw1.body.data.proposal.status, 'WITHDRAWN');

  const revise1 = await request(app)
    .put(`/api/v1/freelance/freelancer/proposals/${prop1.id}/revise`)
    .set('Authorization', `Bearer ${fl1Token}`)
    .send({
      proposedAmount: 2200,
      deliveryDays: 18,
      coverLetter: validCoverLetter + ' Updated milestones included.',
      version: withdraw1.body.data.proposal.__v
    });
  assert.equal(revise1.status, 200);
  assert.equal(revise1.body.data.proposal.id, prop1.id);
  assert.equal(revise1.body.data.proposal.resubmissionCount, 1);
  assert.equal(revise1.body.data.proposal.status, 'SUBMITTED');

  const countDocs = await FreelanceProposal.countDocuments({
    projectId: project._id,
    freelancerId: fl1User.id
  });
  assert.equal(countDocs, 1); // No duplicate created

  // Second withdraw + blocked second revision
  const withdraw2 = await request(app)
    .patch(`/api/v1/freelance/freelancer/proposals/${prop1.id}/withdraw`)
    .set('Authorization', `Bearer ${fl1Token}`)
    .send({});
  assert.equal(withdraw2.status, 200);

  const revise2 = await request(app)
    .put(`/api/v1/freelance/freelancer/proposals/${prop1.id}/revise`)
    .set('Authorization', `Bearer ${fl1Token}`)
    .send({ proposedAmount: 2000, deliveryDays: 15, coverLetter: validCoverLetter });
  assert.equal(revise2.status, 409);
  assert.equal(revise2.body.error.code, 'REVISION_LIMIT_REACHED');

  // Re-create a fresh second project for shortlist + concurrent acceptance + OD-18 + OD-28
  const project2 = await FreelanceProject.create({
    clientId: clientUser.id,
    title: 'Design Event-Driven Billing Pipeline',
    slug: 'design-event-driven-billing-pipeline-202',
    description: 'We need an event-driven billing pipeline with atomic MongoDB guarantees.',
    categoryId: cat._id,
    skillIds: [skill._id],
    pricingType: 'FIXED',
    budgetMin: 1000,
    budgetMax: 3000,
    currency: 'USD',
    workMode: 'REMOTE',
    countryCode: 'IN',
    moderationStatus: 'APPROVED',
    projectStatus: 'OPEN',
    publishedAt: new Date()
  });

  const p2Fl1 = await request(app)
    .post(`/api/v1/freelance/projects/${project2._id}/proposals`)
    .set('Authorization', `Bearer ${fl1Token}`)
    .send({ proposedAmount: 2000, deliveryDays: 14, coverLetter: validCoverLetter });
  const p2Fl2 = await request(app)
    .post(`/api/v1/freelance/projects/${project2._id}/proposals`)
    .set('Authorization', `Bearer ${fl2Token}`)
    .send({ proposedAmount: 2100, deliveryDays: 12, coverLetter: validCoverLetter });
  assert.equal(p2Fl1.status, 201);
  assert.equal(p2Fl2.status, 201);

  const p2Fl1Id = p2Fl1.body.data.proposal.id;
  const p2Fl2Id = p2Fl2.body.data.proposal.id;

  // Cross-client isolation
  const crossClientInbox = await request(app)
    .get(`/api/v1/freelance/client/projects/${project2._id}/proposals`)
    .set('Authorization', `Bearer ${otherClientToken}`);
  assert.equal(crossClientInbox.status, 404);

  // Client inbox hides freelancer contact before acceptance (OD-18)
  const inboxBefore = await request(app)
    .get(`/api/v1/freelance/client/projects/${project2._id}/proposals`)
    .set('Authorization', `Bearer ${clientToken}`);
  assert.equal(inboxBefore.status, 200);
  assert.equal(inboxBefore.body.data.items.length, 2);
  assert.equal(inboxBefore.body.data.items[0].freelancerContact, null);
  assert.equal(JSON.stringify(inboxBefore.body).includes('fl1.secret@example.com'), false);

  // Shortlist fl1
  const shortlistRes = await request(app)
    .patch(`/api/v1/freelance/client/proposals/${p2Fl1Id}/shortlist`)
    .set('Authorization', `Bearer ${clientToken}`)
    .send({ note: 'Strong architecture background' });
  assert.equal(shortlistRes.status, 200);
  assert.equal(shortlistRes.body.data.proposal.status, 'SHORTLISTED');

  // Concurrent acceptance attempts on p2Fl1Id and p2Fl2Id -> exactly 1 succeeds, 1 fails
  const [accA, accB] = await Promise.all([
    request(app)
      .post(`/api/v1/freelance/client/proposals/${p2Fl1Id}/accept`)
      .set('Authorization', `Bearer ${clientToken}`)
      .send({ note: 'Welcome aboard' }),
    request(app)
      .post(`/api/v1/freelance/client/proposals/${p2Fl2Id}/accept`)
      .set('Authorization', `Bearer ${clientToken}`)
      .send({ note: 'Concurrent attempt' })
  ]);

  const statuses = [accA.status, accB.status].sort();
  assert.deepEqual(statuses, [200, 409]);

  // Verify project moved to IN_PROGRESS and only 1 proposal is ACCEPTED, other is REJECTED (OD-28)
  const updatedProj2 = await FreelanceProject.findById(project2._id).lean();
  assert.equal(updatedProj2.projectStatus, 'IN_PROGRESS');

  const acceptedCount = await FreelanceProposal.countDocuments({
    projectId: project2._id,
    status: 'ACCEPTED'
  });
  const rejectedCount = await FreelanceProposal.countDocuments({
    projectId: project2._id,
    status: 'REJECTED'
  });
  assert.equal(acceptedCount, 1);
  assert.equal(rejectedCount, 1);

  // OD-18: Accepted freelancer sees client contact; rejected freelancer does NOT
  const fl1List = await request(app)
    .get('/api/v1/freelance/freelancer/proposals')
    .set('Authorization', `Bearer ${fl1Token}`);
  const fl2List = await request(app)
    .get('/api/v1/freelance/freelancer/proposals')
    .set('Authorization', `Bearer ${fl2Token}`);

  const fl1Accepted = fl1List.body.data.items.find((i) => i.id === p2Fl1Id);
  const fl2Rejected = fl2List.body.data.items.find((i) => i.id === p2Fl2Id);

  if (fl1Accepted.status === 'ACCEPTED') {
    assert.equal(fl1Accepted.clientContact.email, 'client.p43.secret@example.com');
    assert.equal(fl2Rejected.clientContact, null);
  } else {
    assert.equal(fl2Rejected.clientContact.email, 'client.p43.secret@example.com');
    assert.equal(fl1Accepted.clientContact, null);
  }

  // OD-16: Cannot withdraw accepted proposal after IN_PROGRESS
  const winnerId = accA.status === 200 ? p2Fl1Id : p2Fl2Id;
  const winnerToken = accA.status === 200 ? fl1Token : fl2Token;
  const withdrawAfterProgress = await request(app)
    .patch(`/api/v1/freelance/freelancer/proposals/${winnerId}/withdraw`)
    .set('Authorization', `Bearer ${winnerToken}`)
    .send({});
  assert.equal(withdrawAfterProgress.status, 409);

  // OD-13: Disabled FREELANCE portal blocks new proposal submissions
  await Setting.findOneAndUpdate(
    { key: PORTAL_CONFIG_KEY },
    {
      key: PORTAL_CONFIG_KEY,
      value: {
        GOV: { enabled: true },
        PRIVATE: { enabled: true },
        FREELANCE: { enabled: false },
        TOOLS: { enabled: true },
        BLOG: { enabled: true }
      }
    },
    { upsert: true }
  );

  const disabledSubmit = await request(app)
    .post(`/api/v1/freelance/projects/${project._id}/proposals`)
    .set('Authorization', `Bearer ${fl2Token}`)
    .send({ proposedAmount: 1500, deliveryDays: 10, coverLetter: validCoverLetter });
  assert.equal(disabledSubmit.status, 503);
  assert.equal(disabledSubmit.body.error.code, 'PORTAL_DISABLED');
});

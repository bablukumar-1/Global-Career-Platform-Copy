import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/gljobfinder_phase4_5_test?replicaSet=rs0';
process.env.JWT_ACCESS_SECRET = 'test-secret-key-with-more-than-32-characters-0123456789';

const { createApp } = await import('../src/app.js');
const { AuditLog } = await import('../src/models/auditLog.model.js');
const { Category } = await import('../src/models/category.model.js');
const { ClientProfile } = await import('../src/models/clientProfile.model.js');
const { FreelanceProject } = await import('../src/models/freelanceProject.model.js');
const { FreelancerProfile } = await import('../src/models/freelancerProfile.model.js');
const { FreelanceReview } = await import('../src/models/freelanceReview.model.js');
const { OwnerNotification } = await import('../src/models/ownerNotification.model.js');
const { User } = await import('../src/models/user.model.js');
const { hashPassword } = await import('../src/modules/auth/auth.service.js');
const { signAccessToken } = await import('../src/modules/auth/token.service.js');
const { ROLES } = await import('../src/modules/rbac/rbac.constants.js');

const TEST_DB_URI =
  process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/gljobfinder_phase4_5_test?replicaSet=rs0';

async function createUserAndToken(payload) {
  const passwordHash = await hashPassword(payload.password || 'UserPass123!');
  const user = await User.create({ ...payload, passwordHash, status: 'ACTIVE' });
  return {
    token: signAccessToken({ id: user._id.toString(), roleCode: user.roleCode }),
    user: { id: user._id.toString(), ...user.toObject() }
  };
}

test('Phase 4.5: Double-Blind Ratings & Reviews (OD-17 7-day reveal, OD-36, OD-37, OD-13, OD-18)', async (t) => {
  await mongoose.connect(TEST_DB_URI);
  await mongoose.connection.dropDatabase();

  t.after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  const app = createApp();
  await Promise.all([
    FreelancerProfile.init(),
    ClientProfile.init(),
    FreelanceProject.init(),
    FreelanceReview.init()
  ]);

  const { token: ownerToken } = await createUserAndToken({
    email: 'owner.p45@example.com',
    fullName: 'Owner P45',
    roleCode: ROLES.OWNER,
    countryCode: 'IN'
  });
  const { token: adminInToken } = await createUserAndToken({
    email: 'admin.in.p45@example.com',
    fullName: 'Admin IN P45',
    roleCode: ROLES.ADMIN,
    countryCode: 'IN',
    delegatedPermissions: ['freelance:read', 'freelance:moderate', 'freelance:delete'],
    delegatedScope: { portals: ['FREELANCE'], countries: ['IN'] }
  });
  const { token: adminUsToken } = await createUserAndToken({
    email: 'admin.us.p45@example.com',
    fullName: 'Admin US P45',
    roleCode: ROLES.ADMIN,
    countryCode: 'US',
    delegatedPermissions: ['freelance:read', 'freelance:moderate'],
    delegatedScope: { portals: ['FREELANCE'], countries: ['US'] }
  });
  const { token: clientToken, user: clientUser } = await createUserAndToken({
    email: 'client.p45@example.com',
    fullName: 'Client Secret Name',
    phone: '+919988776655',
    roleCode: ROLES.CLIENT,
    countryCode: 'IN'
  });
  const { token: flToken, user: flUser } = await createUserAndToken({
    email: 'fl.p45@example.com',
    fullName: 'Freelancer P45',
    roleCode: ROLES.FREELANCER,
    countryCode: 'IN'
  });

  const cat = await Category.create({
    name: 'Engineering P45',
    slug: 'engineering-p45',
    portalScope: ['FREELANCE'],
    isActive: true
  });

  await ClientProfile.create({
    userId: clientUser.id,
    displayName: 'Client Org',
    countryCode: 'IN',
    completedProjectsCount: 1
  });
  await FreelancerProfile.create({
    userId: flUser.id,
    username: 'flp45',
    displayName: 'Freelancer P45',
    headline: 'Senior Backend Engineer',
    countryCode: 'IN',
    bio: 'Builds reliable distributed systems.',
    isComplete: true,
    isPublic: true,
    moderationStatus: 'APPROVED',
    completedProjectsCount: 1
  });

  const inProgressProj = await FreelanceProject.create({
    clientId: clientUser.id,
    acceptedFreelancerId: flUser.id,
    title: 'In Progress Project',
    slug: 'in-progress-p45',
    description: 'Active project currently in progress and not yet completed for testing.',
    categoryId: cat._id,
    countryCode: 'IN',
    currency: 'INR',
    budgetMin: 5000,
    budgetMax: 10000,
    moderationStatus: 'APPROVED',
    projectStatus: 'IN_PROGRESS'
  });

  const completedProj = await FreelanceProject.create({
    clientId: clientUser.id,
    acceptedFreelancerId: flUser.id,
    title: 'Completed Project P45',
    slug: 'completed-p45',
    description: 'Completed project ready for double-blind review verification and moderation.',
    categoryId: cat._id,
    countryCode: 'IN',
    currency: 'INR',
    budgetMin: 5000,
    budgetMax: 10000,
    moderationStatus: 'APPROVED',
    projectStatus: 'COMPLETED',
    completedAt: new Date()
  });

  // 1. OD-17: IN_PROGRESS project cannot be reviewed
  const blockedInProg = await request(app)
    .post(`/api/v1/freelance/workspace/${inProgressProj._id}/reviews`)
    .set('Authorization', `Bearer ${clientToken}`)
    .send({ rating: 5, comment: 'Trying to review before completion should fail.' });
  assert.equal(blockedInProg.status, 409);

  // 2. Client submits ANONYMOUS review -> BLIND_PENDING
  const clientSubmit = await request(app)
    .post(`/api/v1/freelance/workspace/${completedProj._id}/reviews`)
    .set('Authorization', `Bearer ${clientToken}`)
    .send({
      rating: 4,
      subRatings: { communication: 5, quality: 4, timeliness: 4 },
      comment: '<b>Great</b> delivery with clean architecture and reliable tests.',
      displayMode: 'ANONYMOUS'
    });
  assert.equal(clientSubmit.status, 201);
  assert.equal(clientSubmit.body.data.myReview.blindStatus, 'BLIND_PENDING');
  const clientRevId = clientSubmit.body.data.myReview.id;

  // Freelancer cannot see client's rating/comment while BLIND_PENDING
  const flViewBlind = await request(app)
    .get(`/api/v1/freelance/workspace/${completedProj._id}/reviews`)
    .set('Authorization', `Bearer ${flToken}`);
  assert.equal(flViewBlind.status, 200);
  assert.equal(flViewBlind.body.data.counterpartyReview.blindStatus, 'BLIND_PENDING');
  assert.equal(flViewBlind.body.data.counterpartyReview.comment, undefined);

  // Client can edit while BLIND_PENDING
  const clientEdit = await request(app)
    .patch(`/api/v1/freelance/workspace/${completedProj._id}/reviews/${clientRevId}`)
    .set('Authorization', `Bearer ${clientToken}`)
    .send({ rating: 5, comment: 'Updated review: exceptional delivery and thorough tests.' });
  assert.equal(clientEdit.status, 200);
  assert.equal(clientEdit.body.data.myReview.rating, 5);

  // 3. Freelancer submits second review -> BOTH publish immediately & aggregates update
  const flSubmit = await request(app)
    .post(`/api/v1/freelance/workspace/${completedProj._id}/reviews`)
    .set('Authorization', `Bearer ${flToken}`)
    .send({
      rating: 5,
      comment: 'Clear project requirements and fast client feedback throughout.',
      displayMode: 'PUBLIC'
    });
  assert.equal(flSubmit.status, 201);
  assert.equal(flSubmit.body.data.myReview.blindStatus, 'PUBLISHED');
  assert.equal(flSubmit.body.data.counterpartyReview.blindStatus, 'PUBLISHED');
  assert.equal(flSubmit.body.data.counterpartyReview.reviewerName, 'Verified Client');

  // Published review is immutable
  const editAfterPub = await request(app)
    .patch(`/api/v1/freelance/workspace/${completedProj._id}/reviews/${clientRevId}`)
    .set('Authorization', `Bearer ${clientToken}`)
    .send({ rating: 2 });
  assert.equal(editAfterPub.status, 409);

  // Freelancer posts a reply to the published review (OD-37)
  const replyRes = await request(app)
    .post(`/api/v1/freelance/reviews/${clientRevId}/reply`)
    .set('Authorization', `Bearer ${flToken}`)
    .send({ replyText: 'Thank you for the clear scope and prompt review!' });
  assert.equal(replyRes.status, 200);

  // Public profile reviews show PUBLISHED review with anonymous masking and no email/phone (OD-18)
  const pubReviews = await request(app).get('/api/v1/freelance/freelancers/flp45/reviews');
  assert.equal(pubReviews.status, 200);
  assert.equal(pubReviews.body.data.ratingAverage, 5);
  assert.equal(pubReviews.body.data.ratingCount, 1);
  assert.equal(pubReviews.body.data.items[0].reviewerName, 'Verified Client');
  assert.equal(pubReviews.body.data.items[0].replyText, 'Thank you for the clear scope and prompt review!');
  assert.equal(JSON.stringify(pubReviews.body).includes('client.p45@example.com'), false);
  assert.equal(JSON.stringify(pubReviews.body).includes('Client Secret Name'), false);

  // 4. OD-36: Flagging, Admin Country Scope, HIDE/RESTORE & aggregate recompute
  const flagRes = await request(app)
    .post(`/api/v1/freelance/reviews/${clientRevId}/flag`)
    .set('Authorization', `Bearer ${flToken}`)
    .send({ reason: 'Testing moderation flag workflow on published review.' });
  assert.equal(flagRes.status, 200);

  const outOfScopeMod = await request(app)
    .patch(`/api/v1/freelance/admin/reviews/${clientRevId}/moderate`)
    .set('Authorization', `Bearer ${adminUsToken}`)
    .send({ action: 'HIDE', reason: 'Out of country scope test.' });
  assert.equal(outOfScopeMod.status, 403);

  const hideRes = await request(app)
    .patch(`/api/v1/freelance/admin/reviews/${clientRevId}/moderate`)
    .set('Authorization', `Bearer ${adminInToken}`)
    .send({ action: 'HIDE', reason: 'Temporarily hidden during compliance check.' });
  assert.equal(hideRes.status, 200);

  const flAfterHide = await FreelancerProfile.findOne({ username: 'flp45' }).lean();
  assert.equal(flAfterHide.ratingCount, 0);
  assert.equal(flAfterHide.ratingAverage, 0);

  const ownerNotif = await OwnerNotification.findOne({ action: 'FREELANCE_REVIEW_MODERATED' }).lean();
  assert.ok(ownerNotif);

  const restoreRes = await request(app)
    .patch(`/api/v1/freelance/admin/reviews/${clientRevId}/moderate`)
    .set('Authorization', `Bearer ${adminInToken}`)
    .send({ action: 'RESTORE', reason: 'Verified legitimate feedback; restoring review.' });
  assert.equal(restoreRes.status, 200);

  const flAfterRestore = await FreelancerProfile.findOne({ username: 'flp45' }).lean();
  assert.equal(flAfterRestore.ratingCount, 1);
  assert.equal(flAfterRestore.ratingAverage, 5);

  // 5. OD-17: 7-day automatic reveal when only one party submits
  const oldCompleted = await FreelanceProject.create({
    clientId: clientUser.id,
    acceptedFreelancerId: flUser.id,
    title: 'Old Completed Project',
    slug: 'old-completed-p45',
    description: 'Completed project from 8 days ago to verify 7-day automatic reveal window.',
    categoryId: cat._id,
    countryCode: 'IN',
    currency: 'INR',
    budgetMin: 5000,
    budgetMax: 10000,
    moderationStatus: 'APPROVED',
    projectStatus: 'COMPLETED',
    completedAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000)
  });
  const oldSubmit = await request(app)
    .post(`/api/v1/freelance/workspace/${oldCompleted._id}/reviews`)
    .set('Authorization', `Bearer ${clientToken}`)
    .send({ rating: 3, comment: 'Single-party review after 7 days should auto-publish.' });
  assert.equal(oldSubmit.status, 201);
  assert.equal(oldSubmit.body.data.myReview.blindStatus, 'PUBLISHED');

  // 6. OD-13: Disabled FREELANCE portal blocks public reviews
  const disableRes = await request(app)
    .patch('/api/v1/owner/portals/FREELANCE/status')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ enabled: false });
  assert.equal(disableRes.status, 200);

  const disabledReviews = await request(app).get('/api/v1/freelance/freelancers/flp45/reviews');
  assert.equal(disabledReviews.status, 503);
  assert.equal(disabledReviews.body.error.code, 'PORTAL_DISABLED');

  const auditCount = await AuditLog.countDocuments({ resourceType: 'FreelanceReview' });
  assert.ok(auditCount >= 4);
});

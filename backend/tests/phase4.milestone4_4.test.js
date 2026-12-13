import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/gljobfinder_phase4_4_test?replicaSet=rs0';
process.env.JWT_ACCESS_SECRET = 'test-secret-key-with-more-than-32-characters-0123456789';

const { createApp } = await import('../src/app.js');
const { AuditLog } = await import('../src/models/auditLog.model.js');
const { Category } = await import('../src/models/category.model.js');
const { FreelanceProject } = await import('../src/models/freelanceProject.model.js');
const { FreelancerProfile } = await import('../src/models/freelancerProfile.model.js');
const { Notification } = await import('../src/models/notification.model.js');
const { OwnerNotification } = await import('../src/models/ownerNotification.model.js');
const { Skill } = await import('../src/models/skill.model.js');
const { User } = await import('../src/models/user.model.js');
const { hashPassword } = await import('../src/modules/auth/auth.service.js');
const { signAccessToken } = await import('../src/modules/auth/token.service.js');
const { createUserNotification } = await import('../src/modules/notifications/notifications.service.js');
const { ROLES } = await import('../src/modules/rbac/rbac.constants.js');

const TEST_DB_URI =
  process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/gljobfinder_phase4_4_test?replicaSet=rs0';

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

test('Phase 4.4: Project Workspace Lifecycle, OD-30 to OD-35, Safeguards & In-App Notifications', async (t) => {
  await mongoose.connect(TEST_DB_URI);
  await mongoose.connection.dropDatabase();

  t.after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  const app = createApp({
    rateLimitConfig: { loginMax: 100, authMax: 100, registerMax: 100 }
  });

  const { token: inAdminToken } = await createUserAndToken({
    email: 'admin.in.p44@example.com',
    fullName: 'India Admin',
    phone: '+911111111111',
    roleCode: ROLES.ADMIN,
    delegatedPermissions: ['freelance:read', 'freelance:moderate'],
    delegatedScope: { portals: ['FREELANCE'], countries: ['IN'] }
  });

  const { token: usAdminToken } = await createUserAndToken({
    email: 'admin.us.p44@example.com',
    fullName: 'US Admin',
    phone: '+12025550199',
    roleCode: ROLES.ADMIN,
    delegatedPermissions: ['freelance:read', 'freelance:moderate'],
    delegatedScope: { portals: ['FREELANCE'], countries: ['US'] }
  });

  const { token: clientToken, user: clientUser } = await createUserAndToken({
    email: 'client.p44@example.com',
    fullName: 'Rhea Client',
    phone: '+919999999999',
    roleCode: ROLES.CLIENT,
    countryCode: 'IN'
  });

  const { token: flToken, user: flUser } = await createUserAndToken({
    email: 'fl.p44@example.com',
    fullName: 'Arjun Freelancer',
    phone: '+918888888888',
    roleCode: ROLES.FREELANCER,
    countryCode: 'IN'
  });

  const { token: otherFlToken } = await createUserAndToken({
    email: 'other.fl.p44@example.com',
    fullName: 'Other Freelancer',
    phone: '+917777777777',
    roleCode: ROLES.FREELANCER,
    countryCode: 'IN'
  });

  const cat = await Category.create({
    name: 'Platform Engineering',
    slug: 'platform-engineering',
    portalScope: ['FREELANCE'],
    isActive: true
  });
  const skill = await Skill.create({
    name: 'TypeScript',
    normalizedName: 'typescript',
    slug: 'typescript',
    isActive: true
  });

  await FreelancerProfile.create({
    userId: flUser.id,
    username: 'arjun-fl',
    displayName: 'Arjun Freelancer',
    headline: 'Senior Full-Stack Engineer',
    bio: 'Delivering production Angular and Node.js architectures on schedule.',
    countryCode: 'IN',
    categoryIds: [cat._id],
    skillIds: [skill._id],
    pricingModel: 'FIXED',
    fixedStartingPrice: 1500,
    currency: 'USD',
    isComplete: true,
    isPublic: true,
    moderationStatus: 'APPROVED'
  });

  // Helper to create an OPEN project and accept flToken's proposal
  async function createAcceptedProject(slugSuffix, deadlineAt = new Date(Date.now() + 7 * 86400000)) {
    const proj = await FreelanceProject.create({
      clientId: clientUser.id,
      title: `Lifecycle Project ${slugSuffix}`,
      slug: `lifecycle-project-${slugSuffix}`,
      description: 'Detailed lifecycle project specification with sufficient length for testing.',
      categoryId: cat._id,
      skillIds: [skill._id],
      pricingType: 'FIXED',
      budgetMin: 1000,
      budgetMax: 2000,
      currency: 'USD',
      workMode: 'REMOTE',
      countryCode: 'IN',
      deadlineAt,
      moderationStatus: 'APPROVED',
      projectStatus: 'OPEN',
      publishedAt: new Date()
    });

    const sub = await request(app)
      .post(`/api/v1/freelance/projects/${proj._id}/proposals`)
      .set('Authorization', `Bearer ${flToken}`)
      .send({
        proposedAmount: 1500,
        deliveryDays: 10,
        coverLetter: 'I can deliver this lifecycle project cleanly with full test coverage and documentation.'
      });
    assert.equal(sub.status, 201);

    const acc = await request(app)
      .post(`/api/v1/freelance/client/proposals/${sub.body.data.proposal.id}/accept`)
      .set('Authorization', `Bearer ${clientToken}`)
      .send({ note: 'Accepted' });
    assert.equal(acc.status, 200);
    return proj._id.toString();
  }

  // 1. Project 1: Progress, OD-30 Request, OD-31 Reject, OD-35 Extend Deadline, Atomic Completion
  const p1Id = await createAcceptedProject('alpha-1');
  // Simulate an active IN_PROGRESS project becoming overdue
  await FreelanceProject.updateOne(
    { _id: p1Id },
    { $set: { deadlineAt: new Date(Date.now() - 86400000) } }
  );

  // Unrelated user blocked from workspace
  const unauthWs = await request(app)
    .get(`/api/v1/freelance/workspace/${p1Id}`)
    .set('Authorization', `Bearer ${otherFlToken}`);
  assert.equal(unauthWs.status, 403);

  // Overdue flag true
  const wsGet = await request(app)
    .get(`/api/v1/freelance/workspace/${p1Id}`)
    .set('Authorization', `Bearer ${flToken}`);
  assert.equal(wsGet.status, 200);
  assert.equal(wsGet.body.data.workspace.isOverdue, true);
  assert.equal(wsGet.body.data.workspace.matchedCounterparty.email, 'client.p44@example.com');

  // HTTP link rejected in progress update (OD-23)
  const badProg = await request(app)
    .post(`/api/v1/freelance/workspace/${p1Id}/progress`)
    .set('Authorization', `Bearer ${flToken}`)
    .send({
      summary: 'Posted initial milestone deliverables for review.',
      links: [{ title: 'Repo', url: 'http://insecure.example.com' }]
    });
  assert.equal(badProg.status, 400);

  const okProg = await request(app)
    .post(`/api/v1/freelance/workspace/${p1Id}/progress`)
    .set('Authorization', `Bearer ${flToken}`)
    .send({
      summary: 'Posted initial milestone deliverables for review.',
      links: [{ title: 'Repo', url: 'https://github.com/example/repo' }]
    });
  assert.equal(okProg.status, 200);

  // OD-30: Client cannot request completion
  const clientReqComp = await request(app)
    .post(`/api/v1/freelance/workspace/${p1Id}/request-completion`)
    .set('Authorization', `Bearer ${clientToken}`)
    .send({ note: 'Client trying to request completion should be forbidden.' });
  assert.equal(clientReqComp.status, 403);

  // Freelancer requests completion -> Client rejects (OD-31)
  const flReqComp = await request(app)
    .post(`/api/v1/freelance/workspace/${p1Id}/request-completion`)
    .set('Authorization', `Bearer ${flToken}`)
    .send({ note: 'All modules implemented and verified with unit tests.' });
  assert.equal(flReqComp.status, 200);
  assert.equal(flReqComp.body.data.workspace.lifecycleStage, 'COMPLETION_REQUESTED');

  const shortReject = await request(app)
    .post(`/api/v1/freelance/workspace/${p1Id}/reject-completion`)
    .set('Authorization', `Bearer ${clientToken}`)
    .send({ reason: 'short' });
  assert.equal(shortReject.status, 400);

  const okReject = await request(app)
    .post(`/api/v1/freelance/workspace/${p1Id}/reject-completion`)
    .set('Authorization', `Bearer ${clientToken}`)
    .send({ reason: 'Please add responsive mobile spacing fixes.' });
  assert.equal(okReject.status, 200);
  assert.equal(okReject.body.data.workspace.lifecycleStage, 'ACTIVE');

  // OD-35: Client extends deadline forward
  const futureDate = new Date(Date.now() + 14 * 86400000).toISOString();
  const extRes = await request(app)
    .patch(`/api/v1/freelance/workspace/${p1Id}/extend-deadline`)
    .set('Authorization', `Bearer ${clientToken}`)
    .send({ deadlineAt: futureDate, reason: 'Added extra polish week' });
  assert.equal(extRes.status, 200);
  assert.equal(extRes.body.data.workspace.isOverdue, false);

  // Freelancer re-requests completion -> Client confirms -> completedProjectsCount === 1
  await request(app)
    .post(`/api/v1/freelance/workspace/${p1Id}/request-completion`)
    .set('Authorization', `Bearer ${flToken}`)
    .send({ note: 'Responsive fixes applied and verified across all screens.' });

  const confComp = await request(app)
    .post(`/api/v1/freelance/workspace/${p1Id}/confirm-completion`)
    .set('Authorization', `Bearer ${clientToken}`)
    .send({});
  assert.equal(confComp.status, 200);
  assert.equal(confComp.body.data.workspace.projectStatus, 'COMPLETED');

  const flProf = await FreelancerProfile.findOne({ userId: flUser.id }).lean();
  assert.equal(flProf.completedProjectsCount, 1);

  // Safeguard 1 & 2: Cannot reopen or double-confirm COMPLETED project
  const doubleConf = await request(app)
    .post(`/api/v1/freelance/workspace/${p1Id}/confirm-completion`)
    .set('Authorization', `Bearer ${clientToken}`)
    .send({});
  assert.equal(doubleConf.status, 409);

  const flProfAfter = await FreelancerProfile.findOne({ userId: flUser.id }).lean();
  assert.equal(flProfAfter.completedProjectsCount, 1);

  // 2. Project 2: OD-32 Mutual Cancellation
  const p2Id = await createAcceptedProject('beta-2');
  const reqCancel = await request(app)
    .post(`/api/v1/freelance/workspace/${p2Id}/request-cancellation`)
    .set('Authorization', `Bearer ${clientToken}`)
    .send({ reason: 'Project priorities shifted for Q4.' });
  assert.equal(reqCancel.status, 200);
  assert.equal(reqCancel.body.data.workspace.lifecycleStage, 'CANCELLATION_REQUESTED');

  // Requester cannot self-confirm
  const selfConfirm = await request(app)
    .post(`/api/v1/freelance/workspace/${p2Id}/confirm-cancellation`)
    .set('Authorization', `Bearer ${clientToken}`)
    .send({});
  assert.equal(selfConfirm.status, 403);

  const flConfirmCancel = await request(app)
    .post(`/api/v1/freelance/workspace/${p2Id}/confirm-cancellation`)
    .set('Authorization', `Bearer ${flToken}`)
    .send({});
  assert.equal(flConfirmCancel.status, 200);
  assert.equal(flConfirmCancel.body.data.workspace.projectStatus, 'CANCELLED');

  // 3. Project 3: OD-33 Dispute Freeze & Country-Scoped Admin Resolution
  const p3Id = await createAcceptedProject('gamma-3');
  const openDispute = await request(app)
    .post(`/api/v1/freelance/workspace/${p3Id}/dispute`)
    .set('Authorization', `Bearer ${flToken}`)
    .send({ reason: 'Scope disagreement on deliverables.' });
  assert.equal(openDispute.status, 200);
  assert.equal(openDispute.body.data.workspace.lifecycleStage, 'DISPUTED');

  // Safeguard 5: Unilateral progress & completion blocked while DISPUTED
  const frozenProg = await request(app)
    .post(`/api/v1/freelance/workspace/${p3Id}/progress`)
    .set('Authorization', `Bearer ${clientToken}`)
    .send({ summary: 'Trying to update while disputed.' });
  assert.equal(frozenProg.status, 409);
  assert.equal(frozenProg.body.error.code, 'PROJECT_DISPUTED');

  // US Admin denied on IN project
  const usAdminDenied = await request(app)
    .patch(`/api/v1/freelance/admin/projects/${p3Id}/resolve-dispute`)
    .set('Authorization', `Bearer ${usAdminToken}`)
    .send({ outcome: 'CANCELLED', resolutionNote: 'Attempting out-of-scope resolution.' });
  assert.equal(usAdminDenied.status, 403);

  // IN Admin resolves dispute -> AuditLog + OwnerNotification
  const inAdminResolve = await request(app)
    .patch(`/api/v1/freelance/admin/projects/${p3Id}/resolve-dispute`)
    .set('Authorization', `Bearer ${inAdminToken}`)
    .send({ outcome: 'IN_PROGRESS', resolutionNote: 'Clarified milestone scope with both parties.' });
  assert.equal(inAdminResolve.status, 200);
  assert.equal(inAdminResolve.body.data.project.lifecycleStage, 'ACTIVE');
  assert.equal(inAdminResolve.body.data.project.disputeStatus, 'RESOLVED');

  const auditEntry = await AuditLog.findOne({
    resourceId: p3Id,
    action: 'FREELANCE_PROJECT_DISPUTE_RESOLVED'
  }).lean();
  assert.ok(auditEntry);

  const ownerAlert = await OwnerNotification.findOne({
    action: 'FREELANCE_PROJECT_DISPUTE_RESOLVED'
  }).lean();
  assert.ok(ownerAlert);

  // 4. OD-34 & Safeguards 4, 6: User In-App Notifications, Isolation & Idempotency
  const idemKey = `test_idem_${p1Id}`;
  await createUserNotification({
    userId: flUser.id,
    roleScope: 'FREELANCER',
    type: 'PROJECT_PROGRESS_UPDATED',
    title: 'Idempotent Test',
    message: 'Checking idempotency without contact info.',
    idempotencyKey: idemKey
  });
  await createUserNotification({
    userId: flUser.id,
    roleScope: 'FREELANCER',
    type: 'PROJECT_PROGRESS_UPDATED',
    title: 'Idempotent Test',
    message: 'Checking idempotency without contact info.',
    idempotencyKey: idemKey
  });
  const idemCount = await Notification.countDocuments({ idempotencyKey: idemKey });
  assert.equal(idemCount, 1);

  const flNotifs = await request(app)
    .get('/api/v1/notifications?view=unread')
    .set('Authorization', `Bearer ${flToken}`);
  assert.equal(flNotifs.status, 200);
  assert.equal(flNotifs.body.data.items.length >= 1, true);
  assert.equal(JSON.stringify(flNotifs.body).includes('client.p44@example.com'), false);

  const firstNotifId = flNotifs.body.data.items[0]._id;
  // Cross-user isolation
  const crossMarkRead = await request(app)
    .patch(`/api/v1/notifications/${firstNotifId}/read`)
    .set('Authorization', `Bearer ${otherFlToken}`);
  assert.equal(crossMarkRead.status, 404);

  const markOne = await request(app)
    .patch(`/api/v1/notifications/${firstNotifId}/read`)
    .set('Authorization', `Bearer ${flToken}`);
  assert.equal(markOne.status, 200);
  assert.equal(markOne.body.data.notification.isRead, true);

  const markAll = await request(app)
    .patch('/api/v1/notifications/read-all')
    .set('Authorization', `Bearer ${flToken}`);
  assert.equal(markAll.status, 200);

  const unreadAfter = await request(app)
    .get('/api/v1/notifications/unread-count')
    .set('Authorization', `Bearer ${flToken}`);
  assert.equal(unreadAfter.status, 200);
  assert.equal(unreadAfter.body.data.unreadCount, 0);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/gljobfinder_phase4_2_test?replicaSet=rs0';
process.env.JWT_ACCESS_SECRET = 'test-secret-key-with-more-than-32-characters-0123456789';

const { createApp } = await import('../src/app.js');
const { Category } = await import('../src/models/category.model.js');
const { ClientProfile } = await import('../src/models/clientProfile.model.js');
const { FreelanceProject } = await import('../src/models/freelanceProject.model.js');
const { Location } = await import('../src/models/location.model.js');
const { OwnerNotification } = await import('../src/models/ownerNotification.model.js');
const { Setting } = await import('../src/models/setting.model.js');
const { Skill } = await import('../src/models/skill.model.js');
const { User } = await import('../src/models/user.model.js');
const { hashPassword } = await import('../src/modules/auth/auth.service.js');
const { signAccessToken } = await import('../src/modules/auth/token.service.js');
const { PORTAL_CONFIG_KEY } = await import('../src/modules/portals/portals.service.js');
const { ROLES } = await import('../src/modules/rbac/rbac.constants.js');

const TEST_DB_URI =
  process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/gljobfinder_phase4_2_test';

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

test('Phase 4.2: ClientProfile, Project Lifecycle, OD-15 Pre-Moderation, OD-18 Privacy, OD-26 Closed/Expired, RBAC & Portal Gating', async (t) => {
  await mongoose.connect(TEST_DB_URI);
  await mongoose.connection.dropDatabase();

  t.after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  const app = createApp({
    rateLimitConfig: { loginMax: 100, authMax: 100, registerMax: 100 }
  });

  const { token: ownerToken } = await createUserAndToken({
    email: 'owner.p42@example.com',
    fullName: 'Platform Owner',
    phone: '+911111111111',
    roleCode: ROLES.OWNER
  });

  const { token: inAdminToken } = await createUserAndToken({
    email: 'admin.in.p42@example.com',
    fullName: 'India Admin',
    phone: '+912222222222',
    roleCode: ROLES.ADMIN,
    delegatedPermissions: ['freelance:read', 'freelance:moderate', 'freelance:delete'],
    delegatedScope: { portals: ['FREELANCE'], countries: ['IN'] }
  });

  const { token: clientInToken, user: clientInUser } = await createUserAndToken({
    email: 'client.in.secret@example.com',
    fullName: 'Rohan Kapoor',
    phone: '+919999999999',
    roleCode: ROLES.CLIENT,
    countryCode: 'IN'
  });

  const { token: otherClientToken } = await createUserAndToken({
    email: 'client.us.other@example.com',
    fullName: 'Jane Doe',
    phone: '+12025550111',
    roleCode: ROLES.CLIENT,
    countryCode: 'US'
  });

  const { token: freelancerToken } = await createUserAndToken({
    email: 'freelancer.p42@example.com',
    fullName: 'Freelancer One',
    phone: '+918888888888',
    roleCode: ROLES.FREELANCER,
    countryCode: 'IN'
  });

  const category = await Category.create({
    name: 'Full-Stack Engineering',
    slug: 'full-stack-engineering',
    portalScope: ['FREELANCE'],
    isActive: true
  });
  const skill = await Skill.create({
    name: 'Angular',
    normalizedName: 'angular',
    slug: 'angular',
    isActive: true
  });
  const inLoc = await Location.create({
    name: 'Mumbai',
    slug: 'mumbai',
    countryCode: 'IN',
    levelKey: 'CITY',
    levelDepth: 1,
    ancestorIds: [],
    isActive: true
  });

  // 1. OD-24: ClientProfile auto-initialization & inline update (HTTPS-only website)
  const cpRes = await request(app)
    .get('/api/v1/freelance/client/profile')
    .set('Authorization', `Bearer ${clientInToken}`);
  assert.equal(cpRes.status, 200);
  assert.equal(cpRes.body.data.profile.displayName, 'Rohan Kapoor');
  assert.equal(cpRes.body.data.profile.countryCode, 'IN');

  const badCpRes = await request(app)
    .put('/api/v1/freelance/client/profile')
    .set('Authorization', `Bearer ${clientInToken}`)
    .send({
      displayName: 'Kapoor Tech',
      clientType: 'COMPANY',
      companyName: 'Kapoor Tech Pvt Ltd',
      countryCode: 'IN',
      websiteUrl: 'http://insecure.example.com'
    });
  assert.equal(badCpRes.status, 400);

  const okCpRes = await request(app)
    .put('/api/v1/freelance/client/profile')
    .set('Authorization', `Bearer ${clientInToken}`)
    .send({
      displayName: 'Kapoor Tech',
      clientType: 'COMPANY',
      companyName: 'Kapoor Tech Pvt Ltd',
      countryCode: 'IN',
      locationId: inLoc._id.toString(),
      bio: 'Building enterprise analytics products.',
      websiteUrl: 'https://kapoortech.example.com',
      version: cpRes.body.data.profile.__v
    });
  assert.equal(okCpRes.status, 200);
  assert.equal(okCpRes.body.data.profile.companyName, 'Kapoor Tech Pvt Ltd');

  // Ensure FREELANCER cannot access client project endpoints
  const flForbidden = await request(app)
    .get('/api/v1/freelance/client/projects')
    .set('Authorization', `Bearer ${freelancerToken}`);
  assert.equal(flForbidden.status, 403);

  // 2. Create DRAFT project (with script tag sanitized) + submit for OD-15 pre-moderation
  const createRes = await request(app)
    .post('/api/v1/freelance/client/projects')
    .set('Authorization', `Bearer ${clientInToken}`)
    .send({
      title: 'Build Enterprise Analytics Portal in Angular',
      description: '<p>We need an experienced engineer to build our analytics portal.<script>alert(1)</script></p>',
      requirements: 'Angular 19 and TypeScript experience required.',
      categoryId: category._id.toString(),
      skillIds: [skill._id.toString()],
      pricingType: 'FIXED',
      budgetMin: 1500,
      budgetMax: 3000,
      currency: 'USD',
      experienceLevel: 'EXPERT',
      estimatedDuration: '1_TO_3_MONTHS',
      workMode: 'REMOTE',
      countryCode: 'IN',
      locationId: inLoc._id.toString(),
      submitForReview: false
    });
  assert.equal(createRes.status, 201);
  const project = createRes.body.data.project;
  assert.equal(project.moderationStatus, 'DRAFT');
  assert.equal(project.description.includes('<script'), false);

  // Draft must NOT appear in public discovery or detail
  const pubBefore = await request(app).get('/api/v1/freelance/projects');
  assert.equal(pubBefore.status, 200);
  assert.equal(pubBefore.body.data.items.length, 0);

  const pubDetailDraft = await request(app).get(`/api/v1/freelance/projects/${project.slug}`);
  assert.equal(pubDetailDraft.status, 404);

  // Cross-client isolation
  const crossClientGet = await request(app)
    .get(`/api/v1/freelance/client/projects/${project._id}`)
    .set('Authorization', `Bearer ${otherClientToken}`);
  assert.equal(crossClientGet.status, 404);

  // Submit draft -> PENDING_REVIEW
  const submitRes = await request(app)
    .post(`/api/v1/freelance/client/projects/${project._id}/submit`)
    .set('Authorization', `Bearer ${clientInToken}`)
    .send({ version: project.__v });
  assert.equal(submitRes.status, 200);
  assert.equal(submitRes.body.data.project.moderationStatus, 'PENDING_REVIEW');

  // OCC mismatch check on stale version
  const occFail = await request(app)
    .put(`/api/v1/freelance/client/projects/${project._id}`)
    .set('Authorization', `Bearer ${clientInToken}`)
    .send({
      title: 'Stale Version Update Attempt Title Here',
      description: 'Updated description with enough plain text characters to pass validation.',
      categoryId: category._id.toString(),
      skillIds: [skill._id.toString()],
      pricingType: 'FIXED',
      budgetMin: 1500,
      budgetMax: 3000,
      currency: 'USD',
      countryCode: 'IN',
      version: 0
    });
  assert.equal(occFail.status, 409);

  // 3. Admin rejection requires reason; India Admin can moderate IN project
  const badReject = await request(app)
    .patch(`/api/v1/freelance/admin/projects/${project._id}/moderate`)
    .set('Authorization', `Bearer ${inAdminToken}`)
    .send({ action: 'REJECT', note: 'no' });
  assert.equal(badReject.status, 400);

  const rejectRes = await request(app)
    .patch(`/api/v1/freelance/admin/projects/${project._id}/moderate`)
    .set('Authorization', `Bearer ${inAdminToken}`)
    .send({ action: 'REJECT', note: 'Please clarify deliverables timeline.' });
  assert.equal(rejectRes.status, 200);
  assert.equal(rejectRes.body.data.project.moderationStatus, 'REJECTED');

  // OwnerNotification created for Admin moderation
  const notifCount = await OwnerNotification.countDocuments({
    action: 'FREELANCE_PROJECT_MODERATE_REJECT'
  });
  assert.equal(notifCount >= 1, true);

  // Resubmit rejected project -> PENDING_REVIEW -> Approve
  const resubmitRes = await request(app)
    .post(`/api/v1/freelance/client/projects/${project._id}/submit`)
    .set('Authorization', `Bearer ${clientInToken}`)
    .send({});
  assert.equal(resubmitRes.status, 200);
  assert.equal(resubmitRes.body.data.project.moderationStatus, 'PENDING_REVIEW');

  const approveRes = await request(app)
    .patch(`/api/v1/freelance/admin/projects/${project._id}/moderate`)
    .set('Authorization', `Bearer ${inAdminToken}`)
    .send({ action: 'APPROVE' });
  assert.equal(approveRes.status, 200);
  assert.equal(approveRes.body.data.project.moderationStatus, 'APPROVED');

  // 4. Public discovery & detail + OD-18 contact privacy
  const pubList = await request(app).get('/api/v1/freelance/projects?countryCode=IN&workMode=REMOTE');
  assert.equal(pubList.status, 200);
  assert.equal(pubList.body.data.items.length, 1);
  const pubItem = pubList.body.data.items[0];
  assert.equal(pubItem.slug, project.slug);
  assert.equal(JSON.stringify(pubItem).includes('client.in.secret@example.com'), false);
  assert.equal(JSON.stringify(pubItem).includes('+919999999999'), false);

  const pubDetail = await request(app).get(`/api/v1/freelance/projects/${project.slug}`);
  assert.equal(pubDetail.status, 200);
  assert.equal(pubDetail.body.data.project.isClosedOrExpired, false);
  assert.equal(pubDetail.body.data.project.clientSummary.companyName, 'Kapoor Tech Pvt Ltd');

  // OD-15: Editing approved core fields moves it back to PENDING_REVIEW
  const editApproved = await request(app)
    .put(`/api/v1/freelance/client/projects/${project._id}`)
    .set('Authorization', `Bearer ${clientInToken}`)
    .send({
      title: 'Build Enterprise Analytics Portal in Angular v19',
      description: 'Updated enterprise analytics portal specification with more than fifty characters.',
      categoryId: category._id.toString(),
      skillIds: [skill._id.toString()],
      pricingType: 'FIXED',
      budgetMin: 2000,
      budgetMax: 3500,
      currency: 'USD',
      countryCode: 'IN'
    });
  assert.equal(editApproved.status, 200);
  assert.equal(editApproved.body.data.project.moderationStatus, 'PENDING_REVIEW');

  // Re-approve as Owner
  await request(app)
    .patch(`/api/v1/freelance/admin/projects/${project._id}/moderate`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ action: 'APPROVE' });

  // 5. Admin country scope restriction (US project cannot be moderated by IN Admin)
  const usProj = await request(app)
    .post('/api/v1/freelance/client/projects')
    .set('Authorization', `Bearer ${otherClientToken}`)
    .send({
      title: 'US SaaS Marketing Website Redesign',
      description: 'Looking for a frontend specialist to redesign our US SaaS marketing website.',
      categoryId: category._id.toString(),
      skillIds: [skill._id.toString()],
      pricingType: 'HOURLY',
      budgetMin: 40,
      budgetMax: 75,
      currency: 'USD',
      workMode: 'REMOTE',
      countryCode: 'US',
      submitForReview: true
    });
  assert.equal(usProj.status, 201);

  const crossCountryMod = await request(app)
    .patch(`/api/v1/freelance/admin/projects/${usProj.body.data.project._id}/moderate`)
    .set('Authorization', `Bearer ${inAdminToken}`)
    .send({ action: 'APPROVE' });
  assert.equal(crossCountryMod.status, 403);

  // 6. OD-26: Close project -> excluded from open search, direct URL still returns 200 with isClosedOrExpired: true
  const closeRes = await request(app)
    .patch(`/api/v1/freelance/client/projects/${project._id}/close`)
    .set('Authorization', `Bearer ${clientInToken}`)
    .send({ reason: 'Hired internally' });
  assert.equal(closeRes.status, 200);
  assert.equal(closeRes.body.data.project.projectStatus, 'CLOSED');

  const openAfterClose = await request(app).get('/api/v1/freelance/projects');
  assert.equal(openAfterClose.status, 200);
  assert.equal(openAfterClose.body.data.items.length, 0);

  const closedDirect = await request(app).get(`/api/v1/freelance/projects/${project.slug}`);
  assert.equal(closedDirect.status, 200);
  assert.equal(closedDirect.body.data.project.isClosedOrExpired, true);
  assert.equal(closedDirect.body.data.project.closedReason, 'Hired internally');

  // 7. HIDDEN and soft-deleted projects return 404 on direct URL
  const hideRes = await request(app)
    .patch(`/api/v1/freelance/admin/projects/${project._id}/moderate`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ action: 'HIDE' });
  assert.equal(hideRes.status, 200);

  const hiddenDetail = await request(app).get(`/api/v1/freelance/projects/${project.slug}`);
  assert.equal(hiddenDetail.status, 404);

  const delRes = await request(app)
    .delete(`/api/v1/freelance/admin/projects/${project._id}`)
    .set('Authorization', `Bearer ${inAdminToken}`);
  assert.equal(delRes.status, 200);
  const dbProj = await FreelanceProject.findById(project._id).lean();
  assert.equal(dbProj.isDeleted, true);

  // 8. OD-13: Disabled FREELANCE portal returns 503 PORTAL_DISABLED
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

  const disabledRes = await request(app).get('/api/v1/freelance/projects');
  assert.equal(disabledRes.status, 503);
  assert.equal(disabledRes.body.error.code, 'PORTAL_DISABLED');

  // Admin & Client keep existing management access
  const adminDisabled = await request(app)
    .get('/api/v1/freelance/admin/projects')
    .set('Authorization', `Bearer ${ownerToken}`);
  assert.equal(adminDisabled.status, 200);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/gljobfinder_phase4_1_test?replicaSet=rs0';
process.env.JWT_ACCESS_SECRET = 'test-secret-key-with-more-than-32-characters-0123456789';

const { createApp } = await import('../src/app.js');
const { Category } = await import('../src/models/category.model.js');
const { FreelancerProfile } = await import('../src/models/freelancerProfile.model.js');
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
  process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/gljobfinder_phase4_1_test';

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

test('Phase 4.1: Freelancer Profiles, Pre-Moderation, Directory, Privacy, RBAC, and Portal Gating', async (t) => {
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
    email: 'owner.p41@example.com',
    fullName: 'Platform Owner',
    phone: '+911111111111',
    roleCode: ROLES.OWNER
  });

  const { token: inAdminToken } = await createUserAndToken({
    email: 'admin.in.p41@example.com',
    fullName: 'IN Freelance Admin',
    roleCode: ROLES.ADMIN,
    delegatedPermissions: ['freelance:read', 'freelance:moderate', 'freelance:delete'],
    delegatedScope: { portals: ['FREELANCE'], countries: ['IN'] }
  });

  const { token: f1Token, user: f1User } = await createUserAndToken({
    email: 'freelancer1@example.com',
    fullName: 'Aarav Mehta',
    phone: '+919999888877',
    roleCode: ROLES.FREELANCER,
    countryCode: 'IN'
  });

  const { token: f2Token } = await createUserAndToken({
    email: 'freelancer2@example.com',
    fullName: 'Elena Vance',
    roleCode: ROLES.FREELANCER,
    countryCode: 'US'
  });

  const { token: clientToken } = await createUserAndToken({
    email: 'client1@example.com',
    fullName: 'Client One',
    roleCode: ROLES.CLIENT,
    countryCode: 'US'
  });

  const inCountryLoc = await Location.create({
    countryCode: 'IN',
    name: 'Karnataka',
    slug: 'karnataka',
    levelKey: 'STATE',
    levelDepth: 1,
    ancestorIds: []
  });
  const blrLoc = await Location.create({
    countryCode: 'IN',
    name: 'Bengaluru',
    slug: 'bengaluru',
    levelKey: 'CITY',
    levelDepth: 2,
    parentId: inCountryLoc._id,
    ancestorIds: [inCountryLoc._id]
  });
  const freelanceCat = await Category.create({
    name: 'Web Engineering',
    slug: 'web-engineering',
    portalScope: ['FREELANCE']
  });
  const tsSkill = await Skill.create({
    name: 'TypeScript',
    normalizedName: 'typescript',
    slug: 'typescript'
  });
  const nodeSkill = await Skill.create({
    name: 'Node.js',
    normalizedName: 'node.js',
    slug: 'node-js'
  });

  // 1. Role guard: CLIENT cannot create/read freelancer self-profile
  await request(app)
    .get('/api/v1/freelance/freelancer/profile')
    .set('Authorization', `Bearer ${clientToken}`)
    .expect(403);

  // 2. OD-23 HTTPS-only validation & XSS sanitization
  await request(app)
    .put('/api/v1/freelance/freelancer/profile')
    .set('Authorization', `Bearer ${f1Token}`)
    .send({
      username: 'aarav-mehta',
      displayName: 'Aarav Mehta',
      profilePhotoUrl: 'http://insecure.example.com/pic.png',
      headline: 'Senior Angular & Node.js Consultant',
      bio: 'Over 6 years building scalable web applications and enterprise SaaS backends.',
      countryCode: 'IN',
      locationId: blrLoc._id.toString(),
      experienceYears: 6,
      categoryIds: [freelanceCat._id.toString()],
      skillIds: [tsSkill._id.toString()],
      pricingModel: 'HOURLY',
      hourlyRate: 45,
      currency: 'USD'
    })
    .expect(400);

  await request(app)
    .put('/api/v1/freelance/freelancer/profile')
    .set('Authorization', `Bearer ${f1Token}`)
    .send({
      username: 'aarav-mehta',
      displayName: 'Aarav Mehta',
      profilePhotoUrl: 'javascript:alert(1)',
      headline: 'Senior Angular & Node.js Consultant',
      bio: 'Over 6 years building scalable web applications and enterprise SaaS backends.',
      countryCode: 'IN',
      experienceYears: 6,
      categoryIds: [freelanceCat._id.toString()],
      skillIds: [tsSkill._id.toString()],
      pricingModel: 'HOURLY',
      hourlyRate: 45,
      currency: 'USD'
    })
    .expect(400);

  // 3. Valid profile creation -> PENDING_REVIEW (OD-22 Pre-moderation), hidden from public
  const createRes = await request(app)
    .put('/api/v1/freelance/freelancer/profile')
    .set('Authorization', `Bearer ${f1Token}`)
    .send({
      username: 'aarav-mehta',
      displayName: 'Aarav Mehta',
      profilePhotoUrl: 'https://cdn.example.com/aarav.png',
      headline: 'Senior Angular & Node.js Consultant',
      bio: '<p>Over 6 years building scalable SaaS web platforms.</p><script>alert(1)</script>',
      countryCode: 'IN',
      locationId: blrLoc._id.toString(),
      experienceYears: 6,
      categoryIds: [freelanceCat._id.toString()],
      skillIds: [tsSkill._id.toString(), nodeSkill._id.toString()],
      languages: [{ name: 'English', proficiency: 'FLUENT' }],
      pricingModel: 'HOURLY',
      hourlyRate: 45,
      currency: 'USD',
      availabilityStatus: 'AVAILABLE',
      portfolioItems: [
        {
          title: 'SaaS Portal',
          description: 'Built multi-tenant analytics dashboard.',
          projectUrl: 'https://portfolio.example.com/saas',
          skillsUsed: ['TypeScript']
        }
      ]
    })
    .expect(200);

  const f1ProfileId = createRes.body.data.profile._id;
  assert.equal(createRes.body.data.profile.moderationStatus, 'PENDING_REVIEW');
  assert.equal(createRes.body.data.profile.isComplete, true);
  assert.ok(!String(createRes.body.data.profile.bio).includes('<script>'));

  // Public directory must NOT list PENDING_REVIEW profile
  const publicBeforeApprove = await request(app).get('/api/v1/freelance/freelancers').expect(200);
  assert.equal(publicBeforeApprove.body.data.items.length, 0);
  await request(app).get('/api/v1/freelance/freelancers/aarav-mehta').expect(404);

  // 4. Duplicate username & reserved username checks
  const checkRes = await request(app)
    .get('/api/v1/freelance/freelancers/check-username/aarav-mehta')
    .set('Authorization', `Bearer ${f2Token}`)
    .expect(200);
  assert.equal(checkRes.body.data.available, false);

  await request(app)
    .put('/api/v1/freelance/freelancer/profile')
    .set('Authorization', `Bearer ${f2Token}`)
    .send({
      username: 'aarav-mehta',
      displayName: 'Elena Vance',
      countryCode: 'US',
      pricingModel: 'HOURLY',
      hourlyRate: 80
    })
    .expect(409);

  // 5. Admin Reject with mandatory reason -> triggers OwnerNotification -> Freelancer resubmits
  await request(app)
    .patch(`/api/v1/freelance/admin/profiles/${f1ProfileId}/moderate`)
    .set('Authorization', `Bearer ${inAdminToken}`)
    .send({ action: 'REJECT', note: 'Add more project details' })
    .expect(200);

  const notifCount = await OwnerNotification.countDocuments({
    action: 'FREELANCER_PROFILE_MODERATE_REJECT'
  });
  assert.equal(notifCount, 1);

  const resubRes = await request(app)
    .post('/api/v1/freelance/freelancer/profile/submit')
    .set('Authorization', `Bearer ${f1Token}`)
    .expect(200);
  assert.equal(resubRes.body.data.profile.moderationStatus, 'PENDING_REVIEW');
  assert.equal(resubRes.body.data.profile.rejectionReason, null);

  // 6. Admin Approve (IN) & Owner Approve second freelancer (US)
  await request(app)
    .patch(`/api/v1/freelance/admin/profiles/${f1ProfileId}/moderate`)
    .set('Authorization', `Bearer ${inAdminToken}`)
    .send({ action: 'APPROVE' })
    .expect(200);

  const f2Create = await request(app)
    .put('/api/v1/freelance/freelancer/profile')
    .set('Authorization', `Bearer ${f2Token}`)
    .send({
      username: 'elena-vance',
      displayName: 'Elena Vance',
      headline: 'Principal Cloud Architect & DevOps Specialist',
      bio: 'Ten years architecting reliable distributed cloud infrastructure and Kubernetes platforms.',
      countryCode: 'US',
      experienceYears: 10,
      categoryIds: [freelanceCat._id.toString()],
      skillIds: [nodeSkill._id.toString()],
      pricingModel: 'HOURLY',
      hourlyRate: 95,
      currency: 'USD',
      availabilityStatus: 'BUSY'
    })
    .expect(200);
  const f2ProfileId = f2Create.body.data.profile._id;

  // IN-scoped Admin must receive 403 trying to moderate US profile
  await request(app)
    .patch(`/api/v1/freelance/admin/profiles/${f2ProfileId}/moderate`)
    .set('Authorization', `Bearer ${inAdminToken}`)
    .send({ action: 'APPROVE' })
    .expect(403);

  // Owner approves US profile
  await request(app)
    .patch(`/api/v1/freelance/admin/profiles/${f2ProfileId}/moderate`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ action: 'APPROVE' })
    .expect(200);

  // 7. Public directory search, filters, sorting, and OD-18 privacy
  const dirRes = await request(app)
    .get('/api/v1/freelance/freelancers?sort=experience_desc')
    .expect(200);
  assert.equal(dirRes.body.data.items.length, 2);
  assert.equal(dirRes.body.data.items[0].username, 'elena-vance');
  assert.equal(dirRes.body.data.items[1].username, 'aarav-mehta');
  for (const item of dirRes.body.data.items) {
    assert.equal(item.email, undefined);
    assert.equal(item.phone, undefined);
    assert.equal(item.moderationNote, undefined);
    assert.equal(item.rejectionReason, undefined);
  }

  // Subtree location filter on parent state finds city freelancer
  const subtreeRes = await request(app)
    .get(`/api/v1/freelance/freelancers?locationId=${inCountryLoc._id.toString()}`)
    .expect(200);
  assert.equal(subtreeRes.body.data.items.length, 1);
  assert.equal(subtreeRes.body.data.items[0].username, 'aarav-mehta');

  // Public detail route respects OD-18
  const detailRes = await request(app).get('/api/v1/freelance/freelancers/aarav-mehta').expect(200);
  assert.equal(detailRes.body.data.profile.email, undefined);
  assert.equal(detailRes.body.data.profile.phone, undefined);
  assert.equal(detailRes.body.data.profile.displayName, 'Aarav Mehta');

  // 8. Visibility toggle hides & restores
  await request(app)
    .patch('/api/v1/freelance/freelancer/profile/visibility')
    .set('Authorization', `Bearer ${f1Token}`)
    .send({ isPublic: false })
    .expect(200);
  await request(app).get('/api/v1/freelance/freelancers/aarav-mehta').expect(404);
  await request(app)
    .patch('/api/v1/freelance/freelancer/profile/visibility')
    .set('Authorization', `Bearer ${f1Token}`)
    .send({ isPublic: true })
    .expect(200);

  // 9. Suspended user profile is hidden from public directory & detail
  await User.findByIdAndUpdate(f1User.id, { status: 'SUSPENDED' });
  await request(app).get('/api/v1/freelance/freelancers/aarav-mehta').expect(404);
  await User.findByIdAndUpdate(f1User.id, { status: 'ACTIVE' });
  await request(app).get('/api/v1/freelance/freelancers/aarav-mehta').expect(200);

  // 10. Disabled FREELANCE portal returns 503 on public routes while keeping self/admin access (OD-13)
  await request(app)
    .patch('/api/v1/owner/portals/FREELANCE/status')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ enabled: false, reason: 'Maintenance check' })
    .expect(200);

  const disabledRes = await request(app).get('/api/v1/freelance/freelancers').expect(503);
  assert.equal(disabledRes.body.error.code, 'PORTAL_DISABLED');

  await request(app)
    .get('/api/v1/freelance/freelancer/profile')
    .set('Authorization', `Bearer ${f1Token}`)
    .expect(200);
  await request(app)
    .get('/api/v1/freelance/admin/profiles')
    .set('Authorization', `Bearer ${inAdminToken}`)
    .expect(200);

  // Restore portal & verify soft delete
  await Setting.findOneAndUpdate(
    { key: PORTAL_CONFIG_KEY },
    { $set: { 'value.FREELANCE.enabled': true } }
  );
  await request(app)
    .delete(`/api/v1/freelance/admin/profiles/${f1ProfileId}`)
    .set('Authorization', `Bearer ${inAdminToken}`)
    .expect(200);
  const deletedDoc = await FreelancerProfile.findById(f1ProfileId).lean();
  assert.equal(deletedDoc.isDeleted, true);
});

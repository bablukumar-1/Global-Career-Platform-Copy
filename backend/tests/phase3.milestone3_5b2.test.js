import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/gljobfinder_phase3_m3_5b2_test?replicaSet=rs0';
process.env.JWT_ACCESS_SECRET = 'test-secret-key-with-more-than-32-characters-0123456789';

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { AuditLog } = await import('../src/models/auditLog.model.js');
const { Category } = await import('../src/models/category.model.js');
const { Employer } = await import('../src/models/employer.model.js');
const { GovernmentPost } = await import('../src/models/governmentPost.model.js');
const { Job } = await import('../src/models/job.model.js');
const { Location } = await import('../src/models/location.model.js');
const { SavedItem } = await import('../src/models/savedItem.model.js');
const { Setting } = await import('../src/models/setting.model.js');
const { User } = await import('../src/models/user.model.js');
const { hashPassword } = await import('../src/modules/auth/auth.service.js');
const { signAccessToken } = await import('../src/modules/auth/token.service.js');

const app = createApp();

test.before(async () => {
  await mongoose.connect(env.mongodbUri);
  await SavedItem.syncIndexes();
});

test.after(async () => {
  await mongoose.disconnect();
});

test.beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Employer.deleteMany({}),
    Job.deleteMany({}),
    GovernmentPost.deleteMany({}),
    SavedItem.deleteMany({}),
    Location.deleteMany({}),
    Category.deleteMany({}),
    Setting.deleteMany({}),
    AuditLog.collection.deleteMany({})
  ]);
});

test('Milestone 3.5B-2: Saved Jobs & Government Posts, duplicate safety, ownership isolation, and portal availability', async () => {
  const passwordHash = await hashPassword('StrongPass123!');

  const [owner, empUser, candA, candB] = await User.create([
    { email: 'owner@test.com', passwordHash, fullName: 'Platform Owner', roleCode: 'OWNER' },
    { email: 'emp@test.com', passwordHash, fullName: 'Employer Rep', roleCode: 'EMPLOYER', countryCode: 'IN' },
    { email: 'cand-a@test.com', passwordHash, fullName: 'Candidate A', roleCode: 'CANDIDATE', countryCode: 'IN' },
    { email: 'cand-b@test.com', passwordHash, fullName: 'Candidate B', roleCode: 'CANDIDATE', countryCode: 'US' }
  ]);

  const ownerToken = signAccessToken({ id: owner._id.toString(), roleCode: 'OWNER' });
  const candAToken = signAccessToken({ id: candA._id.toString(), roleCode: 'CANDIDATE' });
  const candBToken = signAccessToken({ id: candB._id.toString(), roleCode: 'CANDIDATE' });

  const [inState, category] = await Promise.all([
    Location.create({ countryCode: 'IN', levelKey: 'state', levelDepth: 1, name: 'Delhi', slug: 'delhi' }),
    Category.create({ name: 'Engineering', slug: 'engineering', scope: 'JOBS' })
  ]);

  const employer = await Employer.create({
    userId: empUser._id,
    companyName: 'Global Systems',
    slug: 'global-systems',
    description: 'Global engineering company',
    countryCode: 'IN',
    locationId: inState._id,
    industryCategoryId: category._id,
    verificationStatus: 'VERIFIED'
  });

  const [publishedJob, draftJob] = await Job.create([
    {
      employerId: employer._id,
      createdBy: empUser._id,
      companyName: employer.companyName,
      title: 'Platform Engineer',
      slug: 'platform-engineer',
      description: '<p>Build resilient platform services across regions.</p>',
      categoryId: category._id,
      countryCode: 'IN',
      workMode: 'REMOTE',
      employmentType: 'FULL_TIME',
      applyMode: 'INTERNAL',
      publicationStatus: 'PUBLISHED',
      publishedAt: new Date()
    },
    {
      employerId: employer._id,
      createdBy: empUser._id,
      companyName: employer.companyName,
      title: 'Unpublished Draft Role',
      slug: 'unpublished-draft-role',
      description: '<p>Draft role not ready for public listing.</p>',
      categoryId: category._id,
      countryCode: 'IN',
      workMode: 'REMOTE',
      employmentType: 'FULL_TIME',
      applyMode: 'INTERNAL',
      publicationStatus: 'DRAFT'
    }
  ]);

  const [govJob, govResult, govAdmitCard] = await GovernmentPost.create([
    {
      postType: 'JOB',
      title: 'UPSC Civil Services Recruitment',
      slug: 'upsc-civil-services',
      departmentName: 'UPSC',
      countryCode: 'IN',
      sourceOrganization: 'UPSC',
      sourceUrl: 'https://upsc.gov.in/notice-1',
      verificationStatus: 'PUBLISHED',
      publishedAt: new Date(),
      createdBy: owner._id
    },
    {
      postType: 'RESULT',
      title: 'SSC CGL Tier 2 Result',
      slug: 'ssc-cgl-tier-2-result',
      departmentName: 'SSC',
      countryCode: 'IN',
      sourceOrganization: 'SSC',
      sourceUrl: 'https://ssc.gov.in/result-1',
      verificationStatus: 'PUBLISHED',
      publishedAt: new Date(),
      createdBy: owner._id
    },
    {
      postType: 'ADMIT_CARD',
      title: 'RRB NTPC Admit Card',
      slug: 'rrb-ntpc-admit-card',
      departmentName: 'Railway Recruitment Board',
      countryCode: 'IN',
      sourceOrganization: 'RRB',
      sourceUrl: 'https://rrbcdg.gov.in/admit-1',
      verificationStatus: 'PUBLISHED',
      publishedAt: new Date(),
      createdBy: owner._id
    }
  ]);

  // 1. Guest requests are rejected with 401
  await request(app).get('/api/v1/saved-items').expect(401);
  await request(app)
    .post('/api/v1/saved-items')
    .send({ itemType: 'JOB', itemId: publishedJob._id.toString() })
    .expect(401);

  // 2. Draft/unpublished job cannot be saved (404)
  await request(app)
    .post('/api/v1/saved-items')
    .set('Authorization', `Bearer ${candAToken}`)
    .send({ itemType: 'JOB', itemId: draftJob._id.toString() })
    .expect(404);

  // 3. Concurrent duplicate saves create only ONE record
  const [save1, save2] = await Promise.all([
    request(app)
      .post('/api/v1/saved-items')
      .set('Authorization', `Bearer ${candAToken}`)
      .send({ itemType: 'JOB', itemId: publishedJob._id.toString() }),
    request(app)
      .post('/api/v1/saved-items')
      .set('Authorization', `Bearer ${candAToken}`)
      .send({ itemType: 'JOB', itemId: publishedJob._id.toString() })
  ]);
  assert.ok([200, 201].includes(save1.status));
  assert.ok([200, 201].includes(save2.status));

  const jobSaveCount = await SavedItem.countDocuments({
    userId: candA._id,
    itemType: 'JOB',
    itemId: publishedJob._id
  });
  assert.equal(jobSaveCount, 1);

  // 4. Candidate A saves multiple Government post types (JOB, RESULT, ADMIT_CARD)
  for (const post of [govJob, govResult, govAdmitCard]) {
    const res = await request(app)
      .post('/api/v1/saved-items')
      .set('Authorization', `Bearer ${candAToken}`)
      .send({ itemType: 'GOV_POST', itemId: post._id.toString() });
    assert.equal(res.status, 201);
  }

  // 5. Candidate A lists all saved items & filters by JOB / GOV_POST
  const allRes = await request(app)
    .get('/api/v1/saved-items')
    .set('Authorization', `Bearer ${candAToken}`)
    .expect(200);
  assert.equal(allRes.body.data.items.length, 4);
  assert.equal(allRes.body.meta.total, 4);

  const jobsFilterRes = await request(app)
    .get('/api/v1/saved-items?itemType=JOB')
    .set('Authorization', `Bearer ${candAToken}`)
    .expect(200);
  assert.equal(jobsFilterRes.body.data.items.length, 1);
  assert.equal(jobsFilterRes.body.data.items[0].listing.slug, 'platform-engineer');

  const govFilterRes = await request(app)
    .get('/api/v1/saved-items?itemType=GOV_POST')
    .set('Authorization', `Bearer ${candAToken}`)
    .expect(200);
  assert.equal(govFilterRes.body.data.items.length, 3);

  const idsRes = await request(app)
    .get('/api/v1/saved-items/ids')
    .set('Authorization', `Bearer ${candAToken}`)
    .expect(200);
  assert.equal(idsRes.body.data.jobIds.length, 1);
  assert.equal(idsRes.body.data.govPostIds.length, 3);

  // 6. Strict user ownership isolation: Candidate B cannot see or delete Candidate A's saved items
  const candBList = await request(app)
    .get('/api/v1/saved-items')
    .set('Authorization', `Bearer ${candBToken}`)
    .expect(200);
  assert.equal(candBList.body.data.items.length, 0);

  const candASavedJobRecordId = jobsFilterRes.body.data.items[0]._id;
  await request(app)
    .delete(`/api/v1/saved-items/${candASavedJobRecordId}`)
    .set('Authorization', `Bearer ${candBToken}`)
    .expect(404);

  // 7. Candidate A unsaves and re-saves Private Job cleanly without duplicate document
  await request(app)
    .delete(`/api/v1/saved-items?itemType=JOB&itemId=${publishedJob._id.toString()}`)
    .set('Authorization', `Bearer ${candAToken}`)
    .expect(200);

  const afterUnsave = await request(app)
    .get('/api/v1/saved-items?itemType=JOB')
    .set('Authorization', `Bearer ${candAToken}`)
    .expect(200);
  assert.equal(afterUnsave.body.data.items.length, 0);

  await request(app)
    .post('/api/v1/saved-items')
    .set('Authorization', `Bearer ${candAToken}`)
    .send({ itemType: 'JOB', itemId: publishedJob._id.toString() })
    .expect(201);

  const totalDocsForJob = await SavedItem.countDocuments({
    userId: candA._id,
    itemType: 'JOB',
    itemId: publishedJob._id
  });
  assert.equal(totalDocsForJob, 1);

  // 8. Portal availability: disabling GOV hides GOV_POST saved items while preserving DB records
  await request(app)
    .patch('/api/v1/owner/portals/GOV/status')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ enabled: false, maintenanceMessage: 'GOV maintenance' })
    .expect(200);

  const govFilterBlocked = await request(app)
    .get('/api/v1/saved-items?itemType=GOV_POST')
    .set('Authorization', `Bearer ${candAToken}`)
    .expect(503);
  assert.equal(govFilterBlocked.body.error.code, 'PORTAL_DISABLED');

  const allWhileGovDisabled = await request(app)
    .get('/api/v1/saved-items')
    .set('Authorization', `Bearer ${candAToken}`)
    .expect(200);
  assert.equal(allWhileGovDisabled.body.data.items.length, 1);
  assert.equal(allWhileGovDisabled.body.data.items[0].itemType, 'JOB');
  assert.deepEqual(allWhileGovDisabled.body.data.disabledPortals, ['GOV']);

  const preservedGovCount = await SavedItem.countDocuments({
    userId: candA._id,
    itemType: 'GOV_POST',
    isDeleted: false
  });
  assert.equal(preservedGovCount, 3);

  // Re-enabling GOV restores access to existing saved records
  await request(app)
    .patch('/api/v1/owner/portals/GOV/status')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ enabled: true })
    .expect(200);

  const allRestored = await request(app)
    .get('/api/v1/saved-items')
    .set('Authorization', `Bearer ${candAToken}`)
    .expect(200);
  assert.equal(allRestored.body.data.items.length, 4);
  assert.deepEqual(allRestored.body.data.disabledPortals, []);

  // Audit logs created
  const createAudit = await AuditLog.findOne({ action: 'SAVED_ITEM_CREATED' }).lean();
  const removeAudit = await AuditLog.findOne({ action: 'SAVED_ITEM_REMOVED' }).lean();
  assert.ok(createAudit);
  assert.ok(removeAudit);
});

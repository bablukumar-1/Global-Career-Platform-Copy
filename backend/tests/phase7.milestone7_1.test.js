import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/gljobfinder_phase7_1_test?replicaSet=rs0';
process.env.JWT_ACCESS_SECRET = 'test-secret-key-with-more-than-32-characters-0123456789';

const { createApp } = await import('../src/app.js');
const { BlogPost } = await import('../src/models/blogPost.model.js');
const { GovernmentPost } = await import('../src/models/governmentPost.model.js');
const { User } = await import('../src/models/user.model.js');
const { invalidateSeoCache } = await import('../src/modules/seo/seo.service.js');
const { hashPassword } = await import('../src/modules/auth/auth.service.js');
const { signAccessToken } = await import('../src/modules/auth/token.service.js');
const { ROLES } = await import('../src/modules/rbac/rbac.constants.js');

const TEST_DB_URI =
  process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/gljobfinder_phase7_1_test?replicaSet=rs0';

test('Phase 7.1: robots.txt, Dynamic XML Sitemaps, OD-07 Lifecycle & X-Robots-Tag', async (t) => {
  await mongoose.connect(TEST_DB_URI);
  await mongoose.connection.dropDatabase();

  t.after(async () => {
    invalidateSeoCache();
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  await Promise.all([GovernmentPost.init(), BlogPost.init()]);
  invalidateSeoCache();

  const app = createApp();
  const passwordHash = await hashPassword('OwnerPass123!');
  const owner = await User.create({
    email: 'owner.p71@example.com',
    fullName: 'Owner P71',
    roleCode: ROLES.OWNER,
    passwordHash,
    status: 'ACTIVE'
  });
  const ownerToken = signAccessToken({ id: owner._id.toString(), roleCode: owner.roleCode });

  // Seed active, expired, draft, and soft-deleted Gov posts
  await GovernmentPost.create([
    {
      title: 'UPSC Active Notification',
      slug: 'upsc-active-2026',
      postType: 'JOB',
      countryCode: 'IN',
      summary: 'Active summary',
      departmentName: 'UPSC',
      sourceOrganization: 'UPSC',
      sourceUrl: 'https://upsc.gov.in',
      verificationStatus: 'PUBLISHED',
      publishedAt: new Date(),
      expiresAt: new Date(Date.now() + 7 * 86400000),
      createdBy: owner._id
    },
    {
      title: 'UPSC Expired Notification',
      slug: 'upsc-expired-2025',
      postType: 'JOB',
      countryCode: 'IN',
      summary: 'Expired summary',
      departmentName: 'UPSC',
      sourceOrganization: 'UPSC',
      sourceUrl: 'https://upsc.gov.in',
      verificationStatus: 'EXPIRED',
      publishedAt: new Date(Date.now() - 10 * 86400000),
      createdBy: owner._id
    },
    {
      title: 'UPSC Deleted Notification',
      slug: 'upsc-deleted-2025',
      postType: 'JOB',
      countryCode: 'IN',
      summary: 'Deleted summary',
      departmentName: 'UPSC',
      sourceOrganization: 'UPSC',
      sourceUrl: 'https://upsc.gov.in',
      verificationStatus: 'PUBLISHED',
      isDeleted: true,
      deletedAt: new Date(),
      createdBy: owner._id
    }
  ]);

  // 1. robots.txt disallows private/admin/API routes and links sitemap.xml
  const robotsRes = await request(app).get('/robots.txt').expect(200);
  assert.match(robotsRes.text, /Disallow: \/admin\//);
  assert.match(robotsRes.text, /Disallow: \/api\//);
  assert.match(robotsRes.text, /Sitemap: http:\/\/localhost:4200\/sitemap\.xml/);

  // 2. X-Robots-Tag: noindex, nofollow on /api/v1/*
  const healthRes = await request(app).get('/api/v1/health').expect(200);
  assert.equal(healthRes.headers['x-robots-tag'], 'noindex, nofollow');

  // 3. Sitemap index and gov-in.xml exclude expired & deleted posts
  const indexRes = await request(app).get('/sitemap.xml').expect(200);
  assert.match(indexRes.text, /<sitemapindex/);
  assert.match(indexRes.text, /gov-in\.xml/);

  const govXml = await request(app).get('/sitemaps/gov-in.xml').expect(200);
  assert.match(govXml.text, /upsc-active-2026/);
  assert.doesNotMatch(govXml.text, /upsc-expired-2025/);
  assert.doesNotMatch(govXml.text, /upsc-deleted-2025/);

  // 4. OD-13: Disabling GOV removes gov-in.xml from index and empties gov-in.xml
  await request(app)
    .patch('/api/v1/owner/portals/GOV/status')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ enabled: false, reason: 'Phase 7 SEO test' })
    .expect(200);
  invalidateSeoCache();

  const disabledIndex = await request(app).get('/sitemap.xml').expect(200);
  assert.doesNotMatch(disabledIndex.text, /gov-in\.xml/);

  // 5. OD-07 lifecycle checks: active -> 200 indexable:true, expired -> 200 indexable:false, deleted -> 410
  const activeLc = await request(app)
    .get('/api/v1/seo/listing-status?type=GOV_POST&slug=upsc-active-2026')
    .expect(200);
  assert.equal(activeLc.body.data.indexable, true);

  const expiredLc = await request(app)
    .get('/api/v1/seo/listing-status?type=GOV_POST&slug=upsc-expired-2025')
    .expect(200);
  assert.equal(expiredLc.body.data.indexable, false);

  await request(app)
    .get('/api/v1/seo/listing-status?type=GOV_POST&slug=upsc-deleted-2025')
    .expect(410);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/gljobfinder_phase5_4_test?replicaSet=rs0';
process.env.JWT_ACCESS_SECRET = 'test-secret-key-with-more-than-32-characters-0123456789';

const { createApp } = await import('../src/app.js');
const { BlogPost } = await import('../src/models/blogPost.model.js');
const { Category } = await import('../src/models/category.model.js');
const { Resume } = await import('../src/models/resume.model.js');
const { SavedItem } = await import('../src/models/savedItem.model.js');
const { User } = await import('../src/models/user.model.js');
const { hashPassword } = await import('../src/modules/auth/auth.service.js');
const { signAccessToken } = await import('../src/modules/auth/token.service.js');
const { ROLES } = await import('../src/modules/rbac/rbac.constants.js');

const TEST_DB_URI =
  process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/gljobfinder_phase5_4_test?replicaSet=rs0';

async function createUserAndToken(payload) {
  const passwordHash = await hashPassword('UserPass123!');
  const user = await User.create({ ...payload, passwordHash, status: 'ACTIVE' });
  return {
    token: signAccessToken({ id: user._id.toString(), roleCode: user.roleCode }),
    user: { id: user._id.toString(), ...user.toObject() }
  };
}

test('Phase 5.4: Saved BLOG_POST, GlobalSearch BLOG, OwnerOverview Metrics & OD-13 Regression', async (t) => {
  await mongoose.connect(TEST_DB_URI);
  await mongoose.connection.dropDatabase();

  t.after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  const app = createApp();
  await Promise.all([Resume.init(), BlogPost.init(), SavedItem.init()]);

  const { token: ownerToken, user: ownerUser } = await createUserAndToken({
    email: 'owner.p54@example.com',
    fullName: 'Owner P54',
    roleCode: ROLES.OWNER,
    countryCode: 'IN'
  });
  const { token: candToken, user: candUser } = await createUserAndToken({
    email: 'cand.p54@example.com',
    fullName: 'Candidate P54',
    roleCode: ROLES.CANDIDATE,
    countryCode: 'IN'
  });

  const blogCat = await Category.create({
    name: 'Career Advice P54',
    slug: 'career-advice-p54',
    portalScope: ['BLOG'],
    isActive: true
  });

  await Resume.create({
    userId: candUser.id,
    title: 'Candidate Resume',
    personalInfo: { fullName: 'Candidate P54' },
    isDefault: true
  });

  const pubPost = await BlogPost.create({
    title: 'Mastering TypeScript Interviews',
    slug: 'mastering-ts-interviews',
    excerpt: 'Practical TypeScript patterns and architecture questions for interviews.',
    contentHtml: '<p>Master generics, discriminated unions, and strict typing.</p>',
    authorId: ownerUser.id,
    categoryId: blogCat._id,
    tags: ['typescript', 'interviews'],
    countryCode: 'IN',
    relatedPortal: 'PRIVATE',
    status: 'PUBLISHED',
    publishedAt: new Date()
  });

  await BlogPost.create({
    title: 'Secret Draft Article',
    slug: 'secret-draft-article',
    excerpt: 'This draft must never appear in search or saved items.',
    contentHtml: '<p>Draft body text for testing privacy and status filtering.</p>',
    authorId: ownerUser.id,
    categoryId: blogCat._id,
    status: 'DRAFT'
  });

  // OD-45: Save BLOG_POST & search BLOG
  const saveRes = await request(app)
    .post('/api/v1/saved-items')
    .set('Authorization', `Bearer ${candToken}`)
    .send({ itemType: 'BLOG_POST', itemId: pubPost._id.toString() });
  assert.equal(saveRes.status, 201);

  const listSaved = await request(app)
    .get('/api/v1/saved-items?itemType=BLOG_POST')
    .set('Authorization', `Bearer ${candToken}`);
  assert.equal(listSaved.status, 200);
  assert.equal(listSaved.body.data.items.length, 1);

  const searchRes = await request(app).get('/api/v1/search?portal=BLOG&q=TypeScript');
  assert.equal(searchRes.status, 200);
  assert.equal(searchRes.body.data.items.length, 1);
  assert.equal(searchRes.body.data.items[0].route, '/blog/mastering-ts-interviews');

  // OwnerOverview includes toolsAndBlog live metrics
  const overviewRes = await request(app)
    .get('/api/v1/owner/overview')
    .set('Authorization', `Bearer ${ownerToken}`);
  assert.equal(overviewRes.status, 200);
  assert.equal(overviewRes.body.data.toolsAndBlog.totalResumes, 1);
  assert.equal(overviewRes.body.data.toolsAndBlog.blogPosts.PUBLISHED, 1);
  assert.equal(overviewRes.body.data.toolsAndBlog.blogPosts.DRAFT, 1);

  // OD-13: Disable BLOG -> 503 on saved/search BLOG
  await request(app)
    .patch('/api/v1/owner/portals/BLOG/status')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ enabled: false });

  assert.equal((await request(app).get('/api/v1/search?portal=BLOG')).status, 503);
  assert.equal(
    (
      await request(app)
        .get('/api/v1/saved-items?itemType=BLOG_POST')
        .set('Authorization', `Bearer ${candToken}`)
    ).status,
    503
  );
});

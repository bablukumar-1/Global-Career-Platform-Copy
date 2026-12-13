import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/gljobfinder_phase5_3_test?replicaSet=rs0';
process.env.JWT_ACCESS_SECRET = 'test-secret-key-with-more-than-32-characters-0123456789';

const { createApp } = await import('../src/app.js');
const { BlogPost } = await import('../src/models/blogPost.model.js');
const { Category } = await import('../src/models/category.model.js');
const { OwnerNotification } = await import('../src/models/ownerNotification.model.js');
const { User } = await import('../src/models/user.model.js');
const { hashPassword } = await import('../src/modules/auth/auth.service.js');
const { signAccessToken } = await import('../src/modules/auth/token.service.js');
const { ROLES } = await import('../src/modules/rbac/rbac.constants.js');

const TEST_DB_URI =
  process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/gljobfinder_phase5_3_test?replicaSet=rs0';

async function createUserAndToken(payload) {
  const passwordHash = await hashPassword('UserPass123!');
  const user = await User.create({ ...payload, passwordHash, status: 'ACTIVE' });
  return {
    token: signAccessToken({ id: user._id.toString(), roleCode: user.roleCode }),
    user: { id: user._id.toString(), ...user.toObject() }
  };
}

test('Phase 5.3: Career Blog Portal, Admin CMS RBAC (OD-43), Lazy Scheduling (OD-44), XSS & OD-13', async (t) => {
  await mongoose.connect(TEST_DB_URI);
  await mongoose.connection.dropDatabase();

  t.after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  const app = createApp();
  await BlogPost.init();

  const { token: ownerToken } = await createUserAndToken({
    email: 'owner.p53@example.com',
    fullName: 'Owner P53',
    roleCode: ROLES.OWNER,
    countryCode: 'IN'
  });
  const { token: writerToken } = await createUserAndToken({
    email: 'writer.p53@example.com',
    fullName: 'Writer Admin',
    roleCode: ROLES.ADMIN,
    countryCode: 'IN',
    delegatedPermissions: ['blog:read', 'blog:write'],
    delegatedScope: { portals: ['BLOG'], countries: ['IN'] }
  });
  const { token: pubToken } = await createUserAndToken({
    email: 'pub.p53@example.com',
    fullName: 'Publisher Admin',
    roleCode: ROLES.ADMIN,
    countryCode: 'IN',
    delegatedPermissions: ['blog:read', 'blog:publish', 'blog:delete'],
    delegatedScope: { portals: ['BLOG'], countries: ['IN'] }
  });

  const blogCat = await Category.create({
    name: 'Interview Guides',
    slug: 'interview-guides',
    portalScope: ['BLOG'],
    isActive: true
  });

  // OD-23: Reject http:// coverImageUrl
  const badCover = await request(app)
    .post('/api/v1/blog/admin/posts')
    .set('Authorization', `Bearer ${writerToken}`)
    .send({
      title: 'System Design Interview Guide',
      excerpt: 'Comprehensive guide to scaling distributed systems for interviews.',
      contentHtml: '<p>Detailed guide content here with examples.</p>',
      coverImageUrl: 'http://insecure.example.com/img.png',
      categoryId: blogCat._id.toString(),
      countryCode: 'IN'
    });
  assert.equal(badCover.status, 400);

  // OD-43: Writer creates DRAFT with script stripped
  const createRes = await request(app)
    .post('/api/v1/blog/admin/posts')
    .set('Authorization', `Bearer ${writerToken}`)
    .send({
      title: 'System Design Interview Guide',
      slug: 'system-design-guide',
      excerpt: 'Comprehensive guide to scaling distributed systems for interviews.',
      contentHtml: '<p>Detailed guide content here with examples.<script>alert(1)</script></p>',
      coverImageUrl: 'https://cdn.example.com/sd.png',
      categoryId: blogCat._id.toString(),
      tags: ['architecture', 'interviews'],
      countryCode: 'IN',
      relatedPortal: 'PRIVATE'
    });
  assert.equal(createRes.status, 201);
  assert.equal(createRes.body.data.post.contentHtml.includes('<script>'), false);
  const postId = createRes.body.data.post._id;

  // Writer cannot publish (403)
  const writerPublish = await request(app)
    .patch(`/api/v1/blog/admin/posts/${postId}/status`)
    .set('Authorization', `Bearer ${writerToken}`)
    .send({ action: 'PUBLISH' });
  assert.equal(writerPublish.status, 403);

  // DRAFT not visible publicly
  const pubBefore = await request(app).get('/api/v1/blog/posts');
  assert.equal(pubBefore.status, 200);
  assert.equal(pubBefore.body.data.items.length, 0);

  // Publisher schedules for future, then simulate time passing -> OD-44 lazy promotion
  const futureDate = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  const schedRes = await request(app)
    .patch(`/api/v1/blog/admin/posts/${postId}/status`)
    .set('Authorization', `Bearer ${pubToken}`)
    .send({ action: 'SCHEDULE', scheduledFor: futureDate });
  assert.equal(schedRes.status, 200);
  assert.equal(schedRes.body.data.post.status, 'SCHEDULED');

  // Move scheduledFor to past and query public list
  await BlogPost.updateOne({ _id: postId }, { $set: { scheduledFor: new Date(Date.now() - 1000) } });
  const pubAfter = await request(app).get('/api/v1/blog/posts?categorySlug=interview-guides');
  assert.equal(pubAfter.status, 200);
  assert.equal(pubAfter.body.data.items.length, 1);

  const detailRes = await request(app).get('/api/v1/blog/posts/system-design-guide');
  assert.equal(detailRes.status, 200);
  assert.equal(detailRes.body.data.post.viewCount, 1);

  const ownerNotif = await OwnerNotification.findOne({ action: 'BLOG_POST_CREATED' }).lean();
  assert.ok(ownerNotif);

  // OD-13: Disable BLOG portal -> public 503, publish blocked, admin read retained
  await request(app)
    .patch('/api/v1/owner/portals/BLOG/status')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ enabled: false });

  assert.equal((await request(app).get('/api/v1/blog/posts')).status, 503);
  assert.equal(
    (
      await request(app)
        .get('/api/v1/blog/admin/posts')
        .set('Authorization', `Bearer ${pubToken}`)
    ).status,
    200
  );
  assert.equal(
    (
      await request(app)
        .patch(`/api/v1/blog/admin/posts/${postId}/status`)
        .set('Authorization', `Bearer ${pubToken}`)
        .send({ action: 'PUBLISH' })
    ).status,
    503
  );
});

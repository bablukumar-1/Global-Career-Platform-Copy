import assert from 'node:assert/strict';
import test, { after, before, beforeEach } from 'node:test';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/gljobfinder_phase2_test?replicaSet=rs0';
process.env.JWT_ACCESS_SECRET = 'test-secret-key-with-more-than-32-characters-0123456789';

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { User } = await import('../src/models/user.model.js');
const { Session } = await import('../src/models/session.model.js');
const { PasswordResetToken } = await import('../src/models/passwordResetToken.model.js');
const { AuditLog } = await import('../src/models/auditLog.model.js');
const { hashPassword } = await import('../src/modules/auth/auth.service.js');
const { consumeDevResetInboxForTest } = await import(
  '../src/modules/auth/passwordResetDelivery.service.js'
);
const { hashToken } = await import('../src/modules/auth/token.service.js');
const { isAuthorized } = await import('../src/middlewares/rbac.middleware.js');
const { ROLES } = await import('../src/modules/rbac/rbac.constants.js');

const app = createApp({ rateLimitConfig: { loginMax: 100, authMax: 200 } });

/**
 * Extracts cookie header string (`name=value`) from supertest `set-cookie` array.
 * @param {string[] | undefined} setCookieHeader
 * @returns {string}
 */
function extractRefreshCookie(setCookieHeader) {
  assert.ok(Array.isArray(setCookieHeader) && setCookieHeader.length > 0, 'Expected Set-Cookie header');
  const match = setCookieHeader.find((c) => c.startsWith('gljf_refresh_token='));
  assert.ok(match, 'Expected gljf_refresh_token cookie');
  return match.split(';')[0];
}

before(async () => {
  await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 5000 });
  await Promise.all([
    User.syncIndexes(),
    Session.syncIndexes(),
    PasswordResetToken.syncIndexes()
  ]);
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Session.deleteMany({}),
    PasswordResetToken.deleteMany({})
  ]);
  await AuditLog.collection.deleteMany({});
});

after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.connection.close();
});

test('Registration: valid public roles, duplicate email, invalid payload, and OWNER/ADMIN rejection', async () => {
  const validRes = await request(app).post('/api/v1/auth/register').send({
    email: 'Candidate1@Example.com',
    password: 'Password123',
    fullName: 'Candidate One',
    role: 'CANDIDATE'
  });
  assert.equal(validRes.status, 201);
  assert.equal(validRes.body.success, true);
  assert.equal(validRes.body.data.user.email, 'candidate1@example.com');
  assert.equal(validRes.body.data.user.roleCode, 'CANDIDATE');
  assert.equal(validRes.body.data.user.passwordHash, undefined);
  assert.equal(validRes.body.data.accessToken, undefined);
  assert.equal(validRes.headers['set-cookie'], undefined);

  const dupRes = await request(app).post('/api/v1/auth/register').send({
    email: 'candidate1@example.com',
    password: 'Password123',
    fullName: 'Candidate Dup',
    role: 'EMPLOYER'
  });
  assert.equal(dupRes.status, 409);

  const invalidRes = await request(app).post('/api/v1/auth/register').send({
    email: 'bad-email',
    password: '123',
    fullName: 'A',
    role: 'CANDIDATE'
  });
  assert.equal(invalidRes.status, 400);

  const ownerRes = await request(app).post('/api/v1/auth/register').send({
    email: 'rogue-owner@example.com',
    password: 'Password123',
    fullName: 'Rogue Owner',
    role: 'OWNER'
  });
  assert.equal(ownerRes.status, 400);

  const adminRes = await request(app).post('/api/v1/auth/register').send({
    email: 'rogue-admin@example.com',
    password: 'Password123',
    fullName: 'Rogue Admin',
    role: 'ADMIN'
  });
  assert.equal(adminRes.status, 400);
});

test('Login: valid login, generic invalid credentials, disabled account, and rate limiting', async () => {
  await request(app).post('/api/v1/auth/register').send({
    email: 'loginuser@example.com',
    password: 'Password123',
    fullName: 'Login User',
    role: 'EMPLOYER'
  });

  const okRes = await request(app).post('/api/v1/auth/login').send({
    email: 'loginuser@example.com',
    password: 'Password123'
  });
  assert.equal(okRes.status, 200);
  assert.ok(okRes.body.data.accessToken);

  const badPassRes = await request(app).post('/api/v1/auth/login').send({
    email: 'loginuser@example.com',
    password: 'WrongPassword1'
  });
  const unknownEmailRes = await request(app).post('/api/v1/auth/login').send({
    email: 'nobody@example.com',
    password: 'WrongPassword1'
  });
  assert.equal(badPassRes.status, 401);
  assert.equal(unknownEmailRes.status, 401);
  assert.equal(badPassRes.body.error.message, unknownEmailRes.body.error.message);

  await User.updateOne({ email: 'loginuser@example.com' }, { $set: { status: 'SUSPENDED' } });
  const suspendedRes = await request(app).post('/api/v1/auth/login').send({
    email: 'loginuser@example.com',
    password: 'Password123'
  });
  assert.equal(suspendedRes.status, 403);

  const strictApp = createApp({ rateLimitConfig: { loginMax: 2, authMax: 50 } });
  await request(strictApp).post('/api/v1/auth/login').send({ email: 'a@b.com', password: 'x' });
  await request(strictApp).post('/api/v1/auth/login').send({ email: 'a@b.com', password: 'x' });
  const limitedRes = await request(strictApp)
    .post('/api/v1/auth/login')
    .send({ email: 'a@b.com', password: 'x' });
  assert.equal(limitedRes.status, 429);
});

test('Tokens & Sessions: /me validation, expired token, refresh rotation, reuse detection, and logout', async () => {
  const regRes = await request(app).post('/api/v1/auth/register').send({
    email: 'sessionuser@example.com',
    password: 'Password123',
    fullName: 'Session User',
    role: 'FREELANCER'
  });
  assert.equal(regRes.status, 201);
  const loginRes = await request(app).post('/api/v1/auth/login').send({
    email: 'sessionuser@example.com',
    password: 'Password123'
  });
  assert.equal(loginRes.status, 200);
  const accessToken = loginRes.body.data.accessToken;
  const cookie1 = extractRefreshCookie(loginRes.headers['set-cookie']);

  const meRes = await request(app)
    .get('/api/v1/me')
    .set('Authorization', `Bearer ${accessToken}`);
  assert.equal(meRes.status, 200);
  assert.equal(meRes.body.data.user.email, 'sessionuser@example.com');

  const expiredToken = jwt.sign(
    { sub: regRes.body.data.user.id, role: 'FREELANCER', type: 'access' },
    env.jwtAccessSecret,
    { expiresIn: -10, issuer: env.jwtIssuer, audience: env.jwtAudience }
  );
  const expiredRes = await request(app)
    .get('/api/v1/me')
    .set('Authorization', `Bearer ${expiredToken}`);
  assert.equal(expiredRes.status, 401);

  const refreshRes = await request(app)
    .post('/api/v1/auth/refresh')
    .set('Cookie', cookie1);
  assert.equal(refreshRes.status, 200);
  const cookie2 = extractRefreshCookie(refreshRes.headers['set-cookie']);
  assert.notEqual(cookie1, cookie2);

  // Reuse of cookie1 triggers token reuse detection & revokes the whole family (including cookie2)
  const reuseRes = await request(app)
    .post('/api/v1/auth/refresh')
    .set('Cookie', cookie1);
  assert.equal(reuseRes.status, 401);
  assert.equal(reuseRes.body.error.code, 'TOKEN_REUSE_DETECTED');

  const revokedFamilyRes = await request(app)
    .post('/api/v1/auth/refresh')
    .set('Cookie', cookie2);
  assert.equal(revokedFamilyRes.status, 401);

  // Fresh login then logout
  const sessionLoginRes = await request(app).post('/api/v1/auth/login').send({
    email: 'sessionuser@example.com',
    password: 'Password123'
  });
  const cookie3 = extractRefreshCookie(sessionLoginRes.headers['set-cookie']);
  const logoutRes = await request(app).post('/api/v1/auth/logout').set('Cookie', cookie3);
  assert.equal(logoutRes.status, 200);

  const afterLogoutRes = await request(app)
    .post('/api/v1/auth/refresh')
    .set('Cookie', cookie3);
  assert.equal(afterLogoutRes.status, 401);
});

test('Password Reset: unknown email privacy, expiry, invalid token, and one-time reuse rejection', async () => {
  await request(app).post('/api/v1/auth/register').send({
    email: 'resetuser@example.com',
    password: 'Password123',
    fullName: 'Reset User',
    role: 'CLIENT'
  });

  const knownForgot = await request(app)
    .post('/api/v1/auth/forgot-password')
    .send({ email: 'resetuser@example.com' });
  const unknownForgot = await request(app)
    .post('/api/v1/auth/forgot-password')
    .send({ email: 'doesnotexist@example.com' });

  assert.equal(knownForgot.status, 200);
  assert.equal(unknownForgot.status, 200);
  assert.equal(knownForgot.body.data.message, unknownForgot.body.data.message);

  const captured = consumeDevResetInboxForTest('resetuser@example.com');
  assert.ok(captured && captured.rawToken);

  const invalidReset = await request(app).post('/api/v1/auth/reset-password').send({
    token: 'a'.repeat(64),
    newPassword: 'NewPassword123'
  });
  assert.equal(invalidReset.status, 400);

  const okReset = await request(app).post('/api/v1/auth/reset-password').send({
    token: captured.rawToken,
    newPassword: 'NewPassword123'
  });
  assert.equal(okReset.status, 200);

  // Reuse of same reset token must fail
  const reuseReset = await request(app).post('/api/v1/auth/reset-password').send({
    token: captured.rawToken,
    newPassword: 'AnotherPassword123'
  });
  assert.equal(reuseReset.status, 400);

  // Expired reset token must fail
  const user = await User.findOne({ email: 'resetuser@example.com' }).lean();
  const expiredRaw = 'b'.repeat(64);
  await PasswordResetToken.create({
    userId: user._id,
    tokenHash: hashToken(expiredRaw),
    expiresAt: new Date(Date.now() - 60000)
  });
  const expiredReset = await request(app).post('/api/v1/auth/reset-password').send({
    token: expiredRaw,
    newPassword: 'NewPassword456'
  });
  assert.equal(expiredReset.status, 400);

  // Login with new password succeeds
  const loginNew = await request(app).post('/api/v1/auth/login').send({
    email: 'resetuser@example.com',
    password: 'NewPassword123'
  });
  assert.equal(loginNew.status, 200);
});

test('RBAC & Owner Governance: role isolation, Admin scopes, and Owner master control', async () => {
  const ownerPasswordHash = await hashPassword('OwnerSecret1234');
  const owner = await User.create({
    email: 'owner@example.com',
    passwordHash: ownerPasswordHash,
    fullName: 'Platform Owner',
    roleCode: ROLES.OWNER,
    isEmailVerified: true,
    status: 'ACTIVE'
  });

  // Duplicate active OWNER must be rejected by unique partial index
  await assert.rejects(
    User.create({
      email: 'owner2@example.com',
      passwordHash: ownerPasswordHash,
      fullName: 'Second Owner',
      roleCode: ROLES.OWNER
    })
  );

  const ownerLogin = await request(app).post('/api/v1/auth/login').send({
    email: 'owner@example.com',
    password: 'OwnerSecret1234'
  });
  const ownerToken = ownerLogin.body.data.accessToken;

  // Standard roles cannot access Owner endpoints
  for (const role of ['CANDIDATE', 'EMPLOYER', 'FREELANCER']) {
    await request(app).post('/api/v1/auth/register').send({
      email: `${role.toLowerCase()}@example.com`,
      password: 'Password123',
      fullName: `${role} User`,
      role
    });
    const login = await request(app).post('/api/v1/auth/login').send({
      email: `${role.toLowerCase()}@example.com`,
      password: 'Password123'
    });
    const res = await request(app)
      .get('/api/v1/owner/admins')
      .set('Authorization', `Bearer ${login.body.data.accessToken}`);
    assert.equal(res.status, 403);
  }

  // Owner creates scoped Admin
  const createAdminRes = await request(app)
    .post('/api/v1/owner/admins')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({
      email: 'admin.in@example.com',
      fullName: 'India Gov Admin',
      password: 'AdminPassword123',
      permissions: ['gov:read', 'gov:verify'],
      scope: { portals: ['GOV'], countries: ['IN'] }
    });
  assert.equal(createAdminRes.status, 201);
  const adminId = createAdminRes.body.data.admin.id;

  const adminLogin = await request(app).post('/api/v1/auth/login').send({
    email: 'admin.in@example.com',
    password: 'AdminPassword123'
  });
  const adminToken = adminLogin.body.data.accessToken;

  // Admin cannot access Owner-exclusive endpoints
  const adminToOwnerRes = await request(app)
    .get('/api/v1/owner/admins')
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(adminToOwnerRes.status, 403);

  const adminEscalateRes = await request(app)
    .patch(`/api/v1/owner/admins/${adminId}/permissions`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ permissions: ['gov:delete'] });
  assert.equal(adminEscalateRes.status, 403);

  // Scope checks (country + portal)
  const adminRecord = createAdminRes.body.data.admin;
  assert.equal(
    isAuthorized(adminRecord, {
      allowedRoles: [ROLES.OWNER, ROLES.ADMIN],
      requiredPermission: 'gov:verify',
      portal: 'GOV',
      countryCode: 'IN'
    }),
    true
  );
  assert.equal(
    isAuthorized(adminRecord, {
      allowedRoles: [ROLES.OWNER, ROLES.ADMIN],
      requiredPermission: 'gov:verify',
      portal: 'GOV',
      countryCode: 'US'
    }),
    false
  );
  assert.equal(
    isAuthorized(adminRecord, {
      allowedRoles: [ROLES.OWNER, ROLES.ADMIN],
      requiredPermission: 'gov:verify',
      portal: 'PRIVATE',
      countryCode: 'IN'
    }),
    false
  );
  assert.equal(
    isAuthorized(
      { roleCode: ROLES.OWNER },
      {
        allowedRoles: [ROLES.OWNER, ROLES.ADMIN],
        requiredPermission: 'gov:verify',
        portal: 'PRIVATE',
        countryCode: 'US'
      }
    ),
    true
  );

  // Owner updates & views audit logs
  const logsRes = await request(app)
    .get('/api/v1/owner/audit-logs')
    .set('Authorization', `Bearer ${ownerToken}`);
  assert.equal(logsRes.status, 200);
  assert.ok(logsRes.body.data.items.length > 0);
  assert.ok(owner._id);
});

test('AuditLog Immutability: single, bulk, document save/deleteOne, and bulkWrite mutations are rejected', async () => {
  const entry = await AuditLog.create({
    actorRole: 'OWNER',
    action: 'IMMUTABILITY_TEST',
    resourceType: 'System'
  });

  // Document-level save() on existing record
  entry.action = 'TAMPERED_SAVE';
  await assert.rejects(entry.save(), /immutable/i);

  // Document-level deleteOne()
  await assert.rejects(entry.deleteOne(), /immutable/i);

  // Query-level single & bulk operations
  await assert.rejects(AuditLog.updateOne({ _id: entry._id }, { $set: { action: 'TAMPERED' } }));
  await assert.rejects(AuditLog.updateMany({}, { $set: { action: 'TAMPERED' } }));
  await assert.rejects(AuditLog.findOneAndUpdate({ _id: entry._id }, { $set: { action: 'TAMPERED' } }));
  await assert.rejects(AuditLog.deleteOne({ _id: entry._id }));
  await assert.rejects(AuditLog.deleteMany({}));
  await assert.rejects(AuditLog.findOneAndDelete({ _id: entry._id }));

  // bulkWrite mutation/deletion attempts
  await assert.rejects(
    AuditLog.bulkWrite([{ updateOne: { filter: { _id: entry._id }, update: { $set: { action: 'TAMPERED' } } } }]),
    /immutable/i
  );
  await assert.rejects(
    AuditLog.bulkWrite([{ deleteOne: { filter: { _id: entry._id } } }]),
    /immutable/i
  );
});

test('Security Hardening: CSRF Origin/Referer 403, PATCH /me OCC 409, account lockout 429, and concurrent refresh atomicity', async () => {
  await request(app).post('/api/v1/auth/register').send({
    email: 'hardening@example.com',
    password: 'Password123',
    fullName: 'Hardening User',
    role: 'CANDIDATE'
  });
  const loginRes = await request(app).post('/api/v1/auth/login').send({
    email: 'hardening@example.com',
    password: 'Password123'
  });
  const accessToken = loginRes.body.data.accessToken;
  const refreshCookie = extractRefreshCookie(loginRes.headers['set-cookie']);

  // 1. Mismatched Origin (CORS_FORBIDDEN) and Referer (CSRF_ORIGIN_FORBIDDEN) on refresh and logout return 403
  const badOriginRefresh = await request(app)
    .post('/api/v1/auth/refresh')
    .set('Origin', 'https://evil.example.com')
    .set('Cookie', refreshCookie);
  assert.equal(badOriginRefresh.status, 403);
  assert.equal(badOriginRefresh.body.error.code, 'CORS_FORBIDDEN');

  const badRefererLogout = await request(app)
    .post('/api/v1/auth/logout')
    .set('Referer', 'https://evil.example.com/attack')
    .set('Cookie', refreshCookie);
  assert.equal(badRefererLogout.status, 403);
  assert.equal(badRefererLogout.body.error.code, 'CSRF_ORIGIN_FORBIDDEN');

  // 2. PATCH /api/v1/me OCC conflict (409) on stale version
  const okUpdate = await request(app)
    .patch('/api/v1/me')
    .set('Authorization', `Bearer ${accessToken}`)
    .send({ fullName: 'Hardening Updated', version: 0 });
  assert.equal(okUpdate.status, 200);
  assert.equal(okUpdate.body.data.user.version, 1);

  const staleUpdate = await request(app)
    .patch('/api/v1/me')
    .set('Authorization', `Bearer ${accessToken}`)
    .send({ fullName: 'Stale Overwrite', version: 0 });
  assert.equal(staleUpdate.status, 409);
  assert.equal(staleUpdate.body.error.code, 'CONFLICT');

  // 3. Concurrent refresh requests with same cookie: atomic rotation allows only one 200
  const [r1, r2] = await Promise.all([
    request(app).post('/api/v1/auth/refresh').set('Cookie', refreshCookie),
    request(app).post('/api/v1/auth/refresh').set('Cookie', refreshCookie)
  ]);
  const statuses = [r1.status, r2.status].sort();
  assert.deepEqual(statuses, [200, 401]);

  // 4. Account lockout after 5 consecutive failed logins -> 6th returns 429 ACCOUNT_LOCKED
  for (let i = 0; i < 5; i += 1) {
    const failRes = await request(app).post('/api/v1/auth/login').send({
      email: 'hardening@example.com',
      password: 'WrongPassword1'
    });
    assert.equal(failRes.status, 401);
  }
  const lockedRes = await request(app).post('/api/v1/auth/login').send({
    email: 'hardening@example.com',
    password: 'Password123'
  });
  assert.equal(lockedRes.status, 429);
  assert.equal(lockedRes.body.error.code, 'ACCOUNT_LOCKED');
});

test('Change Password: keeps active session, updates hash, rejects invalid or identical password', async () => {
  await request(app).post('/api/v1/auth/register').send({
    email: 'changepw@example.com',
    password: 'Password123',
    fullName: 'Change Pw User',
    role: 'EMPLOYER'
  });
  const loginRes = await request(app).post('/api/v1/auth/login').send({
    email: 'changepw@example.com',
    password: 'Password123'
  });
  const token = loginRes.body.data.accessToken;

  const unauthRes = await request(app).post('/api/v1/auth/change-password').send({
    currentPassword: 'Password123',
    newPassword: 'NewPassword456'
  });
  assert.equal(unauthRes.status, 401);

  const wrongCur = await request(app)
    .post('/api/v1/auth/change-password')
    .set('Authorization', `Bearer ${token}`)
    .send({ currentPassword: 'WrongPassword1', newPassword: 'NewPassword456' });
  assert.equal(wrongCur.status, 400);

  const samePw = await request(app)
    .post('/api/v1/auth/change-password')
    .set('Authorization', `Bearer ${token}`)
    .send({ currentPassword: 'Password123', newPassword: 'Password123' });
  assert.equal(samePw.status, 400);

  const okRes = await request(app)
    .post('/api/v1/auth/change-password')
    .set('Authorization', `Bearer ${token}`)
    .send({ currentPassword: 'Password123', newPassword: 'NewPassword456' });
  assert.equal(okRes.status, 200);

  // Active session still works (user stays logged in)
  const meAfter = await request(app).get('/api/v1/me').set('Authorization', `Bearer ${token}`);
  assert.equal(meAfter.status, 200);

  // New password works for login
  const newLogin = await request(app).post('/api/v1/auth/login').send({
    email: 'changepw@example.com',
    password: 'NewPassword456'
  });
  assert.equal(newLogin.status, 200);
});

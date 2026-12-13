/**
 * @fileoverview Scheduled & opt-in Job Alert Email Digest service (Phase 8.1, OD-02 & OD-54).
 * - Requires explicit `emailDigestConsent: true` and configured SMTP (`isSmtpConfigured()`).
 * - Uses atomic multi-process MongoDB lease lock (`AlertDigestLock`).
 * - Prevents duplicate listing sends via `lastDigestedAt` + `AlertDigestDelivery` (`digestRunKey`).
 * - Supports signed HMAC-SHA256 one-click unsubscribe (never affects security/password-reset emails).
 */

import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import { AlertDigestDelivery } from '../../models/alertDigestDelivery.model.js';
import { AlertDigestLock } from '../../models/alertDigestLock.model.js';
import { AlertSubscription } from '../../models/alertSubscription.model.js';
import { FreelanceProject } from '../../models/freelanceProject.model.js';
import { GovernmentPost } from '../../models/governmentPost.model.js';
import { Job } from '../../models/job.model.js';
import { User } from '../../models/user.model.js';
import { AppError } from '../../utils/appError.js';
import { deliverEmail, isSmtpConfigured } from '../notifications/emailDelivery.service.js';
import { getAllPortalConfigs } from '../portals/portals.service.js';

const PROCESS_OWNER_ID = crypto.randomUUID();
const DIGEST_LOCK_KEY = 'alert_digest_scheduler_lock';
const LOCK_LEASE_MS = 5 * 60 * 1000;

/**
 * Signs a stateless HMAC-SHA256 unsubscribe token for a user's alert digest.
 *
 * @param {string} userId
 * @returns {string}
 */
export function signDigestUnsubscribeToken(userId) {
  const payload = Buffer.from(JSON.stringify({ uid: String(userId), purpose: 'alert_digest_unsub' })).toString(
    'base64url'
  );
  const sig = crypto
    .createHmac('sha256', env.jwtAccessSecret)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

/**
 * Verifies a signed digest unsubscribe token and returns `userId`.
 *
 * @param {string} token
 * @returns {string}
 */
export function verifyDigestUnsubscribeToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) {
    throw new AppError('Invalid unsubscribe token', 400, 'INVALID_UNSUBSCRIBE_TOKEN');
  }
  const [payload, sig] = token.split('.');
  const expected = crypto
    .createHmac('sha256', env.jwtAccessSecret)
    .update(payload)
    .digest('base64url');
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    throw new AppError('Invalid unsubscribe token', 400, 'INVALID_UNSUBSCRIBE_TOKEN');
  }
  const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  if (!decoded?.uid || decoded.purpose !== 'alert_digest_unsub') {
    throw new AppError('Invalid unsubscribe token', 400, 'INVALID_UNSUBSCRIBE_TOKEN');
  }
  return decoded.uid;
}

/**
 * Immediately disables email digest consent for a user via signed one-click token.
 * Does NOT unsubscribe users from essential account/security notifications.
 *
 * @param {string} token
 * @returns {Promise<{ unsubscribed: true }>}
 */
export async function unsubscribeDigestByToken(token) {
  const userId = verifyDigestUnsubscribeToken(token);
  await AlertSubscription.updateOne(
    { userId },
    {
      $set: {
        emailDigestConsent: false,
        digestFrequency: 'OFF'
      }
    }
  );
  return { unsubscribed: true };
}

async function acquireDigestLock() {
  const now = new Date();
  const lockedUntil = new Date(now.getTime() + LOCK_LEASE_MS);
  try {
    const doc = await AlertDigestLock.findOneAndUpdate(
      {
        lockKey: DIGEST_LOCK_KEY,
        $or: [{ lockedUntil: { $lte: now } }, { lockedUntil: { $exists: false } }]
      },
      {
        $set: {
          lockKey: DIGEST_LOCK_KEY,
          ownerId: PROCESS_OWNER_ID,
          lockedUntil
        }
      },
      { upsert: true, new: true }
    ).lean();
    return doc?.ownerId === PROCESS_OWNER_ID;
  } catch (err) {
    if (err && err.code === 11000) return false;
    throw err;
  }
}

async function releaseDigestLock() {
  await AlertDigestLock.deleteOne({ lockKey: DIGEST_LOCK_KEY, ownerId: PROCESS_OWNER_ID });
}

function getHourInTimezone(date, timeZone) {
  try {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: timeZone || 'UTC',
      hour: 'numeric',
      hour12: false
    });
    const hour = Number(fmt.format(date));
    return Number.isNaN(hour) ? date.getUTCHours() : hour % 24;
  } catch {
    return date.getUTCHours();
  }
}

function buildWindowKey(now, frequency) {
  const isoDay = now.toISOString().slice(0, 10);
  if (frequency === 'DAILY') {
    return isoDay;
  }
  const jan1 = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((now - jan1) / 86400000 + jan1.getUTCDay() + 1) / 7);
  return `${now.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

/**
 * Runs scheduled opt-in email digests with atomic multi-process lock, timezone window check,
 * missed-run catchup, and strict duplicate-listing prevention.
 *
 * @param {{ now?: Date, forceIgnoreHour?: boolean }} [options]
 * @returns {Promise<{ skipped: boolean, reason?: string, sentCount: number }>}
 */
export async function runScheduledAlertDigests(options = {}) {
  const simulateInTest =
    env.nodeEnv === 'test' && process.env.TEST_SMTP_SIMULATE_CONFIGURED === 'true';

  if (!isSmtpConfigured() && !simulateInTest) {
    return { skipped: true, reason: 'SMTP_UNCONFIGURED', sentCount: 0 };
  }

  const acquired = await acquireDigestLock();
  if (!acquired) {
    return { skipped: true, reason: 'LOCKED_BY_OTHER_PROCESS', sentCount: 0 };
  }

  const now = options.now || new Date();
  let sentCount = 0;

  try {
    const { items: portalStatuses } = await getAllPortalConfigs();
    const enabledPortals = new Set((portalStatuses || []).filter((p) => p.enabled).map((p) => p.code));

    const subs = await AlertSubscription.find({
      isActive: true,
      emailDigestConsent: true,
      digestFrequency: { $in: ['DAILY', 'WEEKLY'] }
    }).lean();

    for (const sub of subs) {
      const targetHour = sub.digestPreferredHour ?? 8;
      const localHour = getHourInTimezone(now, sub.digestTimezone);
      const minIntervalMs = (sub.digestFrequency === 'WEEKLY' ? 6.5 : 0.85) * 24 * 60 * 60 * 1000;
      const dueByCatchup = sub.lastDigestedAt && now.getTime() - new Date(sub.lastDigestedAt).getTime() >= minIntervalMs;

      if (!options.forceIgnoreHour && localHour !== targetHour && !dueByCatchup) {
        continue;
      }

      const windowKey = buildWindowKey(now, sub.digestFrequency);
      const digestRunKey = `${sub.userId.toString()}:${sub.digestFrequency}:${windowKey}`;

      const existingRun = await AlertDigestDelivery.findOne({ digestRunKey }).lean();
      if (existingRun && (existingRun.status === 'SENT' || existingRun.retryCount >= 3)) {
        continue;
      }

      const user = await User.findById(sub.userId).select('email fullName status isDeleted').lean();
      if (!user || user.isDeleted || user.status !== 'ACTIVE' || !user.email) {
        continue;
      }

      const maxLookbackMs = (sub.digestFrequency === 'WEEKLY' ? 10 : 2) * 24 * 60 * 60 * 1000;
      const since = sub.lastDigestedAt
        ? new Date(Math.max(new Date(sub.lastDigestedAt).getTime(), now.getTime() - maxLookbackMs))
        : new Date(now.getTime() - maxLookbackMs);

      const priorDeliveries = await AlertDigestDelivery.find({
        userId: sub.userId,
        status: 'SENT'
      })
        .select('sentListings')
        .sort({ createdAt: -1 })
        .limit(10)
        .lean();

      const alreadySentSet = new Set();
      for (const del of priorDeliveries) {
        for (const item of del.sentListings || []) {
          alreadySentSet.add(`${item.targetType}:${item.targetId.toString()}`);
        }
      }

      const allowedPortals = (sub.portals?.length ? sub.portals : ['GOV', 'PRIVATE']).filter((p) =>
        enabledPortals.has(p)
      );

      const candidates = [];
      if (allowedPortals.includes('GOV')) {
        const govQuery = {
          isDeleted: false,
          verificationStatus: 'PUBLISHED',
          publishedAt: { $gt: since },
          $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }]
        };
        if (sub.countries?.length) govQuery.countryCode = { $in: sub.countries };
        if (sub.postTypes?.length) govQuery.postType = { $in: sub.postTypes };
        const posts = await GovernmentPost.find(govQuery)
          .select('title slug countryCode postType')
          .sort({ publishedAt: -1 })
          .limit(10)
          .lean();
        for (const p of posts) {
          if (!alreadySentSet.has(`GOV_POST:${p._id.toString()}`)) {
            candidates.push({
              targetType: 'GOV_POST',
              targetId: p._id,
              title: p.title,
              url: `${env.publicSiteUrl}/gov/${String(p.countryCode).toLowerCase()}/jobs/${p.slug}`
            });
          }
        }
      }

      if (allowedPortals.includes('PRIVATE')) {
        const jobQuery = {
          isDeleted: false,
          publicationStatus: 'PUBLISHED',
          verificationStatus: 'VERIFIED',
          publishedAt: { $gt: since },
          $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }]
        };
        if (sub.countries?.length) jobQuery.countryCode = { $in: sub.countries };
        const jobs = await Job.find(jobQuery)
          .select('title slug')
          .sort({ publishedAt: -1 })
          .limit(10)
          .lean();
        for (const j of jobs) {
          if (!alreadySentSet.has(`JOB:${j._id.toString()}`)) {
            candidates.push({
              targetType: 'JOB',
              targetId: j._id,
              title: j.title,
              url: `${env.publicSiteUrl}/jobs/${j.slug}`
            });
          }
        }
      }

      if (allowedPortals.includes('FREELANCE')) {
        const flQuery = {
          isDeleted: false,
          moderationStatus: 'APPROVED',
          projectStatus: 'OPEN',
          publishedAt: { $gt: since }
        };
        if (sub.countries?.length) flQuery.countryCode = { $in: sub.countries };
        const projects = await FreelanceProject.find(flQuery)
          .select('title slug')
          .sort({ publishedAt: -1 })
          .limit(10)
          .lean();
        for (const p of projects) {
          if (!alreadySentSet.has(`FREELANCE_PROJECT:${p._id.toString()}`)) {
            candidates.push({
              targetType: 'FREELANCE_PROJECT',
              targetId: p._id,
              title: p.title,
              url: `${env.publicSiteUrl}/freelance/projects/${p.slug}`
            });
          }
        }
      }

      const kw = String(sub.keywords || '').trim().toLowerCase();
      const filtered = kw
        ? candidates.filter((c) => {
            const lower = c.title.toLowerCase();
            return kw
              .split(/[,\s]+/)
              .filter(Boolean)
              .some((t) => lower.includes(t));
          })
        : candidates;

      if (filtered.length === 0) {
        continue;
      }

      const deliveryDoc = await AlertDigestDelivery.findOneAndUpdate(
        { digestRunKey },
        {
          $setOnInsert: {
            userId: sub.userId,
            digestRunKey,
            frequency: sub.digestFrequency,
            status: 'SENDING',
            sentListings: filtered.map((c) => ({ targetType: c.targetType, targetId: c.targetId }))
          }
        },
        { upsert: true, new: true }
      );

      if (deliveryDoc.status === 'SENT') {
        continue;
      }

      const unsubToken = signDigestUnsubscribeToken(sub.userId.toString());
      const unsubUrl = `${env.publicSiteUrl}/api/v1/alerts/digest/unsubscribe?token=${encodeURIComponent(unsubToken)}`;
      const lines = filtered.map((c, idx) => `${idx + 1}. ${c.title}\n   ${c.url}`).join('\n\n');

      try {
        const mailResult = await deliverEmail({
          to: user.email,
          subject: `Your ${sub.digestFrequency.toLowerCase()} Career Alert Digest (${filtered.length} new)`,
          text: `Hello ${user.fullName || 'Member'},\n\nHere are new matching opportunities:\n\n${lines}\n\nUnsubscribe from email digests anytime: ${unsubUrl}`,
          category: 'DIGEST',
          hasDigestConsent: sub.emailDigestConsent === true
        });

        if (mailResult.delivered) {
          await AlertDigestDelivery.updateOne(
            { _id: deliveryDoc._id },
            { $set: { status: 'SENT', sentAt: now } }
          );
          await AlertSubscription.updateOne(
            { _id: sub._id },
            { $set: { lastDigestedAt: now } }
          );
          sentCount += 1;
        } else {
          await AlertDigestDelivery.updateOne(
            { _id: deliveryDoc._id },
            { $set: { status: 'FAILED' }, $inc: { retryCount: 1 } }
          );
        }
      } catch {
        await AlertDigestDelivery.updateOne(
          { _id: deliveryDoc._id },
          { $set: { status: 'FAILED' }, $inc: { retryCount: 1 } }
        );
      }
    }

    return { skipped: false, sentCount };
  } finally {
    await releaseDigestLock().catch(() => {});
  }
}

/**
 * Starts the built-in Node.js hourly alert digest scheduler (`.unref()`ed).
 *
 * @returns {NodeJS.Timeout}
 */
export function startAlertDigestScheduler() {
  const timer = setInterval(() => {
    void runScheduledAlertDigests().catch((err) => {
      console.error(`[ALERT_DIGEST] Scheduler error: ${err.message}`);
    });
  }, 60 * 60 * 1000);

  if (typeof timer.unref === 'function') {
    timer.unref();
  }
  return timer;
}

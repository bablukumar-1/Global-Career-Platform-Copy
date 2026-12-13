import { env } from '../../config/env.js';
import { deliverEmail, isSmtpConfigured } from '../notifications/emailDelivery.service.js';

/** @type {Array<{ email: string, rawToken: string, expiresAt: Date }>} */
const devResetInbox = [];

/**
 * Delivers a password reset token using a safe development-only in-memory sink when
 * no free SMTP provider is configured.
 * - Never writes raw tokens to standard application logs or audit logs.
 * - Never pretends an email was sent in production.
 *
 * @param {{ email: string, rawToken: string, expiresAt: Date }} payload
 * @returns {Promise<{ delivered: boolean, mode: 'dev-sink' | 'unconfigured' }>}
 */
export async function deliverPasswordResetToken(payload) {
  if (isSmtpConfigured() && env.nodeEnv !== 'test') {
    const resetUrl = `${env.publicSiteUrl}/auth/reset-password?token=${encodeURIComponent(payload.rawToken)}`;
    const result = await deliverEmail({
      to: payload.email,
      subject: 'Password Reset Request — Global Career Platform',
      text: `You requested a password reset. Use this link before ${payload.expiresAt.toISOString()}:\n\n${resetUrl}\n\nIf you did not request this, ignore this email.`,
      category: 'SECURITY'
    });
    if (result.delivered) {
      return { delivered: true, mode: 'smtp' };
    }
  }

  if (env.nodeEnv === 'development' || env.nodeEnv === 'test') {
    devResetInbox.push({
      email: payload.email,
      rawToken: payload.rawToken,
      expiresAt: payload.expiresAt
    });
    if (devResetInbox.length > 50) {
      devResetInbox.shift();
    }
    return { delivered: true, mode: 'dev-sink' };
  }

  return { delivered: false, mode: 'unconfigured' };
}

/**
 * Test/dev-only helper to retrieve and clear the latest captured reset token for an email.
 * Not exposed over any public HTTP endpoint.
 *
 * @param {string} email
 * @returns {{ email: string, rawToken: string, expiresAt: Date } | null}
 */
export function consumeDevResetInboxForTest(email) {
  if (env.nodeEnv !== 'test') {
    return null;
  }
  const normalized = String(email).trim().toLowerCase();
  for (let i = devResetInbox.length - 1; i >= 0; i -= 1) {
    if (devResetInbox[i].email === normalized) {
      return devResetInbox[i];
    }
  }
  return null;
}

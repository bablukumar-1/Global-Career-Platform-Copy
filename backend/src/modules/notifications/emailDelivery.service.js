/**
 * @fileoverview Optional zero-cost SMTP email delivery adapter (OD-02).
 * - Never exposes SMTP credentials or email contents in logs.
 * - Keeps transactional SECURITY emails strictly separate from opt-in DIGEST emails.
 * - Falls back safely to unconfigured/test-sink mode when SMTP_* env vars are absent.
 */

import net from 'node:net';
import tls from 'node:tls';
import { env } from '../../config/env.js';

/** @type {Array<{ to: string, subject: string, text: string, category: string, sentAt: Date }>} */
const testEmailSink = [];

/**
 * Checks whether optional zero-cost SMTP configuration is present in environment variables.
 *
 * @returns {boolean}
 */
export function isSmtpConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_FROM);
}

/**
 * Minimal zero-dependency SMTP client over TCP/TLS (`AUTH LOGIN` / plain `STARTTLS`-less relay).
 *
 * @param {{ to: string, subject: string, text: string }} mail
 * @returns {Promise<void>}
 */
async function sendViaSmtpSocket(mail) {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 465);
  const secure = process.env.SMTP_SECURE !== 'false';
  const from = process.env.SMTP_FROM;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  await new Promise((resolve, reject) => {
    const socket = secure
      ? tls.connect({ host, port, rejectUnauthorized: true })
      : net.connect({ host, port });

    socket.setTimeout(10000);
    let stage = 0;
    let buffer = '';

    const writeLine = (line) => socket.write(`${line}\r\n`);

    const onError = (err) => {
      socket.destroy();
      reject(err);
    };

    socket.on('error', onError);
    socket.on('timeout', () => onError(new Error('SMTP connection timed out')));

    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      if (!buffer.endsWith('\n')) return;
      const lines = buffer.trim().split(/\r?\n/);
      buffer = '';
      const last = lines[lines.length - 1] || '';
      const code = Number(last.slice(0, 3));
      if (Number.isNaN(code) || code >= 400) {
        onError(new Error(`SMTP error response: ${code}`));
        return;
      }

      if (stage === 0) {
        stage = 1;
        writeLine(`EHLO localhost`);
      } else if (stage === 1) {
        if (user && pass) {
          stage = 2;
          writeLine('AUTH LOGIN');
        } else {
          stage = 4;
          writeLine(`MAIL FROM:<${from}>`);
        }
      } else if (stage === 2) {
        stage = 3;
        writeLine(Buffer.from(user, 'utf8').toString('base64'));
      } else if (stage === 3) {
        stage = 35;
        writeLine(Buffer.from(pass, 'utf8').toString('base64'));
      } else if (stage === 35) {
        stage = 4;
        writeLine(`MAIL FROM:<${from}>`);
      } else if (stage === 4) {
        stage = 5;
        writeLine(`RCPT TO:<${mail.to}>`);
      } else if (stage === 5) {
        stage = 6;
        writeLine('DATA');
      } else if (stage === 6) {
        stage = 7;
        const safeSubject = String(mail.subject).replace(/[\r\n]/g, ' ');
        writeLine(
          `From: ${from}\r\nTo: ${mail.to}\r\nSubject: ${safeSubject}\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n${mail.text}\r\n.`
        );
      } else if (stage === 7) {
        stage = 8;
        writeLine('QUIT');
        socket.end();
        resolve();
      }
    });
  });
}

/**
 * Delivers an email using optional zero-cost SMTP when configured, or safe fallback.
 *
 * @param {{
 *   to: string,
 *   subject: string,
 *   text: string,
 *   category: 'SECURITY' | 'DIGEST',
 *   hasDigestConsent?: boolean
 * }} payload
 * @returns {Promise<{ delivered: boolean, mode: 'smtp' | 'test-sink' | 'unconfigured' | 'no-consent' }>}
 */
export async function deliverEmail(payload) {
  if (payload.category === 'DIGEST' && payload.hasDigestConsent !== true) {
    return { delivered: false, mode: 'no-consent' };
  }

  if (env.nodeEnv === 'test' && process.env.FORCE_REAL_SMTP_IN_TEST !== 'true') {
    if (process.env.TEST_SMTP_SIMULATE_CONFIGURED === 'true') {
      testEmailSink.push({
        to: payload.to,
        subject: payload.subject,
        text: payload.text,
        category: payload.category,
        sentAt: new Date()
      });
      if (testEmailSink.length > 50) testEmailSink.shift();
      return { delivered: true, mode: 'test-sink' };
    }
    return { delivered: false, mode: 'unconfigured' };
  }

  if (!isSmtpConfigured()) {
    return { delivered: false, mode: 'unconfigured' };
  }

  await sendViaSmtpSocket({
    to: payload.to,
    subject: payload.subject,
    text: payload.text
  });
  return { delivered: true, mode: 'smtp' };
}

/**
 * Test-only helper to inspect captured emails in `testEmailSink`.
 *
 * @returns {Array<{ to: string, subject: string, text: string, category: string, sentAt: Date }>}
 */
export function getTestEmailSink() {
  return env.nodeEnv === 'test' ? [...testEmailSink] : [];
}

/**
 * Test-only helper to clear `testEmailSink`.
 */
export function clearTestEmailSink() {
  if (env.nodeEnv === 'test') {
    testEmailSink.length = 0;
  }
}

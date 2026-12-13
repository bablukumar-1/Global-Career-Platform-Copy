/**
 * @fileoverview AES-256-GCM encryption/decryption helpers for zero-cost MongoDB backups (OD-53).
 */

import crypto from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const TAG_BYTES = 16;

/**
 * Derives a 32-byte AES key from a secret string using SHA-256.
 *
 * @param {string} secret
 * @returns {Buffer}
 */
export function deriveBackupKey(secret) {
  if (!secret || typeof secret !== 'string' || secret.length < 16) {
    throw new Error('BACKUP_ENCRYPTION_KEY must be at least 16 characters');
  }
  return crypto.createHash('sha256').update(secret, 'utf8').digest();
}

/**
 * Encrypts a binary buffer using AES-256-GCM (`[IV (12B) | AuthTag (16B) | Ciphertext]`).
 *
 * @param {Buffer} plainBuffer
 * @param {string} secret
 * @returns {Buffer}
 */
export function encryptBackupBuffer(plainBuffer, secret) {
  const key = deriveBackupKey(secret);
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plainBuffer), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]);
}

/**
 * Decrypts an AES-256-GCM backup buffer produced by `encryptBackupBuffer`.
 *
 * @param {Buffer} encryptedBuffer
 * @param {string} secret
 * @returns {Buffer}
 */
export function decryptBackupBuffer(encryptedBuffer, secret) {
  if (!Buffer.isBuffer(encryptedBuffer) || encryptedBuffer.length <= IV_BYTES + TAG_BYTES) {
    throw new Error('Invalid encrypted backup payload');
  }
  const key = deriveBackupKey(secret);
  const iv = encryptedBuffer.subarray(0, IV_BYTES);
  const tag = encryptedBuffer.subarray(IV_BYTES, IV_BYTES + TAG_BYTES);
  const ciphertext = encryptedBuffer.subarray(IV_BYTES + TAG_BYTES);

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

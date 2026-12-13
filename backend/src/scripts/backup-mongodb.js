/**
 * @fileoverview Automated zero-cost encrypted MongoDB backup script (OD-53).
 * Runs `mongodump --archive --gzip`, encrypts with AES-256-GCM, and prunes old archives.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { encryptBackupBuffer } from '../modules/backup/backupCrypto.js';

dotenv.config();

const mongoUri = process.env.MONGODB_URI;
const encryptionKey = process.env.BACKUP_ENCRYPTION_KEY;
const backupDir = path.resolve(process.env.BACKUP_DIR || './backups');
const retentionDays = Number(process.env.BACKUP_RETENTION_DAYS || 14);

if (!mongoUri || !encryptionKey) {
  console.error('[BACKUP] MONGODB_URI and BACKUP_ENCRYPTION_KEY are required.');
  process.exit(1);
}

fs.mkdirSync(backupDir, { recursive: true });

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const outPath = path.join(backupDir, `gljobfinder-${stamp}.archive.gz.enc`);

try {
  const dumpBuffer = execFileSync('mongodump', [`--uri=${mongoUri}`, '--archive', '--gzip'], {
    maxBuffer: 256 * 1024 * 1024
  });
  const encrypted = encryptBackupBuffer(dumpBuffer, encryptionKey);
  fs.writeFileSync(outPath, encrypted);
  console.info(`[BACKUP] Encrypted backup written: ${outPath} (${encrypted.length} bytes)`);

  const cutoffMs = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
  for (const file of fs.readdirSync(backupDir)) {
    if (!file.endsWith('.archive.gz.enc')) continue;
    const full = path.join(backupDir, file);
    const stat = fs.statSync(full);
    if (stat.mtimeMs < cutoffMs) {
      fs.unlinkSync(full);
      console.info(`[BACKUP] Pruned expired backup: ${file}`);
    }
  }
} catch (err) {
  console.error(`[BACKUP] Failed: ${err.message}`);
  process.exit(1);
}

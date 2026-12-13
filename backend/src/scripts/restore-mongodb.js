/**
 * @fileoverview Encrypted MongoDB restore script (OD-53).
 * Requires explicit `--target-uri` and `--file` arguments to prevent accidental dev/prod overwrites.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import dotenv from 'dotenv';
import { decryptBackupBuffer } from '../modules/backup/backupCrypto.js';

dotenv.config();

const args = process.argv.slice(2);
const fileArg = args.find((a) => a.startsWith('--file='))?.slice('--file='.length);
const targetUri = args.find((a) => a.startsWith('--target-uri='))?.slice('--target-uri='.length);
const encryptionKey = process.env.BACKUP_ENCRYPTION_KEY;

if (!fileArg || !targetUri || !encryptionKey) {
  console.error(
    '[RESTORE] Usage: node src/scripts/restore-mongodb.js --file=<path.enc> --target-uri=<mongodb://...> (with BACKUP_ENCRYPTION_KEY set)'
  );
  process.exit(1);
}

try {
  const encrypted = fs.readFileSync(fileArg);
  const decryptedArchive = decryptBackupBuffer(encrypted, encryptionKey);
  execFileSync('mongorestore', [`--uri=${targetUri}`, '--archive', '--gzip', '--drop'], {
    input: decryptedArchive,
    stdio: ['pipe', 'inherit', 'inherit']
  });
  console.info(`[RESTORE] Completed restore into target URI from ${fileArg}`);
} catch (err) {
  console.error(`[RESTORE] Failed: ${err.message}`);
  process.exit(1);
}

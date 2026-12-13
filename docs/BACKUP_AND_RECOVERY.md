# Zero-Cost MongoDB Backup & Recovery Runbook (`OD-53`)

## 1. Policy Summary (₹0 Budget)
- **Mechanism:** `mongodump --archive --gzip` piped through AES-256-GCM encryption (`backend/src/modules/backup/backupCrypto.js`).
- **Storage:** Local/host-mounted directory outside the web root (`BACKUP_DIR`, never committed to Git).
- **Retention Policy:** Keep daily encrypted archives for **14 days** (`BACKUP_RETENTION_DAYS=14`), pruning older `.archive.gz.enc` files automatically after each successful backup.
- **Key Management:** `BACKUP_ENCRYPTION_KEY` (minimum 16 characters, stored only in host environment/secrets manager, separate from backup storage).

## 2. Running Automated Backups
```bash
cd backend
MONGODB_URI="mongodb://..." BACKUP_ENCRYPTION_KEY="..." BACKUP_DIR="/var/backups/gljobfinder" node src/scripts/backup-mongodb.js
```
Schedule daily via OS `cron` (Linux) or Task Scheduler (Windows) at off-peak UTC hours.

## 3. Isolated Restore Verification Drill
Never restore onto a live or shared development database. Always test against an isolated temporary database:
```bash
cd backend
BACKUP_ENCRYPTION_KEY="..." node src/scripts/restore-mongodb.js \
  --file=/var/backups/gljobfinder/gljobfinder-YYYY-MM-DD.archive.gz.enc \
  --target-uri="mongodb://127.0.0.1:27017/gljobfinder_restore_drill?replicaSet=rs0"
```
Verify collection counts and indexes (`syncIndexes()`), then drop the temporary drill database.

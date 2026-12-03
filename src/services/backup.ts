/**
 * Encrypted Backup & Disaster Recovery Service.
 * Generates and imports portable, timestamped, zero-knowledge encrypted JSON backup archives.
 * Plaintext secrets NEVER enter the backup file; all entries remain AES-256-GCM encrypted.
 */

import { CanaryData } from '../crypto/types';
import { EncryptedVaultRecord } from '../storage/types';
import {
  getCanary,
  saveCanary,
  getAllEncryptedRecords,
  getEncryptedRecord,
  putEncryptedRecord,
} from '../storage/vaultStorage';
import { validateCanary } from '../crypto/canary';
import { deriveMasterKey } from '../crypto/kdf';
import { decryptVaultItem, encryptVaultItem } from '../crypto/cipher';
import { base64ToUint8Array } from '../crypto/utils';

export const BACKUP_FORMAT_VERSION = 1;
export const BACKUP_APP_IDENTIFIER = 'paradoxkey';
export const LEGACY_BACKUP_APP_IDENTIFIER = 'antigravity-vault';

export interface EncryptedBackupArchive {
  version: number;
  app: typeof BACKUP_APP_IDENTIFIER | typeof LEGACY_BACKUP_APP_IDENTIFIER;
  exportedAt: string;
  canary: CanaryData;
  records: EncryptedVaultRecord[];
}

export interface BackupImportResult {
  total: number;
  restored: number;
  skipped: number;
}

/**
 * Compiles all encrypted records and vault canary into an exportable archive.
 * Initiates browser file download if running in client environment.
 */
export async function exportEncryptedBackup(): Promise<EncryptedBackupArchive> {
  const canary = await getCanary();
  if (!canary) {
    throw new Error('Cannot export backup: Vault metadata is missing or uninitialized');
  }

  const records = await getAllEncryptedRecords(true);

  const archive: EncryptedBackupArchive = {
    version: BACKUP_FORMAT_VERSION,
    app: BACKUP_APP_IDENTIFIER,
    exportedAt: new Date().toISOString(),
    canary,
    records,
  };

  // If in browser, trigger automatic download
  if (typeof document !== 'undefined' && typeof URL.createObjectURL === 'function') {
    const jsonStr = JSON.stringify(archive, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const dateStr = new Date().toISOString().split('T')[0];
    const link = document.createElement('a');
    link.href = url;
    link.download = `paradoxkey-backup-${dateStr}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return archive;
}

/**
 * Validates, parses, and restores an encrypted backup archive into the vault.
 *
 * @param jsonContent Serialized JSON content of the backup file.
 * @param currentKey Optional active master key to verify password compatibility.
 */
export async function importEncryptedBackup(
  jsonContent: string,
  currentKey?: CryptoKey,
  backupPassword?: string
): Promise<BackupImportResult> {
  let archive: EncryptedBackupArchive;

  try {
    archive = JSON.parse(jsonContent) as EncryptedBackupArchive;
  } catch {
    throw new Error('Invalid backup file: Not valid JSON format');
  }

  // Validate schema & header
  const isValidApp = archive.app === BACKUP_APP_IDENTIFIER || archive.app === LEGACY_BACKUP_APP_IDENTIFIER;
  if (
    !isValidApp ||
    !archive.canary ||
    !Array.isArray(archive.records)
  ) {
    throw new Error('Invalid backup file: Incompatible format or corrupt structure');
  }

  let sourceKeyForReencryption: CryptoKey | null = null;

  // If active master key is provided, verify compatibility or re-encrypt using backupPassword
  if (currentKey) {
    const isValidKey = await validateCanary(archive.canary, currentKey);
    if (!isValidKey) {
      if (!backupPassword) {
        throw new Error('Password mismatch: This backup was encrypted with a different master password');
      }
      const salt = base64ToUint8Array(archive.canary.salt);
      const derivedBackupKey = await deriveMasterKey(backupPassword, salt);
      const isBackupValid = await validateCanary(archive.canary, derivedBackupKey);
      if (!isBackupValid) {
        throw new Error('Incorrect backup master password. Please verify and try again.');
      }
      sourceKeyForReencryption = derivedBackupKey;
    }
  } else {
    // Fresh setup restore: restore canary
    const existingCanary = await getCanary();
    if (!existingCanary) {
      await saveCanary(archive.canary);
    }
  }

  let restored = 0;
  let skipped = 0;

  for (const record of archive.records) {
    if (!record.id || !record.ciphertext || !record.iv) {
      skipped++;
      continue;
    }

    let recordToSave = record;
    if (sourceKeyForReencryption && currentKey && !record.isDeleted) {
      const plaintext = await decryptVaultItem(
        { ciphertext: record.ciphertext, iv: record.iv },
        sourceKeyForReencryption
      );
      const reEncrypted = await encryptVaultItem(plaintext, currentKey);
      recordToSave = {
        ...record,
        ciphertext: reEncrypted.ciphertext,
        iv: reEncrypted.iv,
      };
    }

    const local = await getEncryptedRecord(record.id);

    // Last-Write-Wins check against local record
    if (local) {
      const localTime = new Date(local.updatedAt).getTime();
      const backupTime = new Date(recordToSave.updatedAt).getTime();
      if (backupTime >= localTime) {
        await putEncryptedRecord({ ...recordToSave, syncStatus: 'pending' }, true);
        restored++;
      } else {
        skipped++;
      }
    } else {
      await putEncryptedRecord({ ...recordToSave, syncStatus: 'pending' }, true);
      restored++;
    }
  }

  return {
    total: archive.records.length,
    restored,
    skipped,
  };
}

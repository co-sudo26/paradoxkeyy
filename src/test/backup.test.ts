import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import 'fake-indexeddb/auto';
import {
  exportEncryptedBackup,
  importEncryptedBackup,
  BACKUP_APP_IDENTIFIER,
  BACKUP_FORMAT_VERSION,
} from '../services/backup';
import {
  clearVaultDatabase,
  closeVaultDB,
  saveCanary,
  saveVaultItem,
  getVaultItem,
} from '../storage';
import {
  deriveMasterKey,
  createCanary,
  generateSalt,
  VaultItemPayload,
} from '../crypto';

describe('Slice 7: Encrypted Backup & Disaster Recovery', () => {
  let masterKey: CryptoKey;
  let testSalt: Uint8Array;

  beforeEach(async () => {
    await clearVaultDatabase();
    testSalt = generateSalt(16);
    masterKey = await deriveMasterKey('BackupMasterKey#2026', testSalt);
  });

  afterEach(() => {
    closeVaultDB();
  });

  it('throws an error when exporting from an uninitialized vault', async () => {
    await expect(exportEncryptedBackup()).rejects.toThrow(
      'Cannot export backup: Vault metadata is missing or uninitialized'
    );
  });

  it('exports all encrypted records and canary without exposing plaintext secrets', async () => {
    const canary = await createCanary(masterKey, testSalt);
    await saveCanary(canary);

    const secretItem: VaultItemPayload = {
      id: 'cred-backup-1',
      title: 'ProtonMail',
      username: 'user@pm.me',
      password: 'SuperSecretPassword#99',
      notes: 'Contains high entropy backup key',
      category: 'Email',
      createdAt: '2026-03-01T12:00:00.000Z',
      updatedAt: '2026-03-01T12:00:00.000Z',
    };

    await saveVaultItem(secretItem, masterKey);

    const archive = await exportEncryptedBackup();

    expect(archive.version).toBe(BACKUP_FORMAT_VERSION);
    expect(archive.app).toBe(BACKUP_APP_IDENTIFIER);
    expect(archive.canary.canaryCiphertext).toBe(canary.canaryCiphertext);
    expect(archive.records).toHaveLength(1);
    expect(archive.records[0].id).toBe('cred-backup-1');

    // Zero-Knowledge verification: serialized archive must NEVER contain plaintext secrets
    const archiveJson = JSON.stringify(archive);
    expect(archiveJson).not.toContain('SuperSecretPassword#99');
    expect(archiveJson).not.toContain('user@pm.me');
    expect(archiveJson).not.toContain('Contains high entropy backup key');
  });

  it('imports and restores encrypted backup successfully into a fresh vault', async () => {
    // 1. Setup and export
    const canary = await createCanary(masterKey, testSalt);
    await saveCanary(canary);

    const item: VaultItemPayload = {
      id: 'item-restore-1',
      title: 'GitHub Personal Access Token',
      username: 'antigravity-dev',
      password: 'ghp_secret_access_token_12345',
      category: 'API Keys',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await saveVaultItem(item, masterKey);
    const archive = await exportEncryptedBackup();
    const serializedArchive = JSON.stringify(archive);

    // 2. Wipe vault (simulate fresh device or disaster recovery)
    await clearVaultDatabase();

    // 3. Import backup into fresh vault
    const result = await importEncryptedBackup(serializedArchive);
    expect(result.total).toBe(1);
    expect(result.restored).toBe(1);
    expect(result.skipped).toBe(0);

    // 4. Verify record can be decrypted with the original master key
    const restored = await getVaultItem('item-restore-1', masterKey);
    expect(restored).not.toBeNull();
    expect(restored?.title).toBe('GitHub Personal Access Token');
    expect(restored?.username).toBe('antigravity-dev');
    expect(restored?.password).toBe('ghp_secret_access_token_12345');
  });

  it('rejects backup with password mismatch when active master key is passed', async () => {
    const canary = await createCanary(masterKey, testSalt);
    await saveCanary(canary);
    const archive = await exportEncryptedBackup();
    const serializedArchive = JSON.stringify(archive);

    // Different master key
    const differentKey = await deriveMasterKey('CompletelyDifferentPassword#1', testSalt);

    await expect(
      importEncryptedBackup(serializedArchive, differentKey)
    ).rejects.toThrow('Password mismatch: This backup was encrypted with a different master password');
  });

  it('rejects malformed or invalid JSON structure', async () => {
    await expect(importEncryptedBackup('not valid json')).rejects.toThrow(
      'Invalid backup file: Not valid JSON format'
    );

    await expect(
      importEncryptedBackup(JSON.stringify({ someField: 'unknown' }))
    ).rejects.toThrow('Invalid backup file: Incompatible format or corrupt structure');
  });

  it('resolves conflicts using Last-Write-Wins (LWW) timestamps', async () => {
    const canary = await createCanary(masterKey, testSalt);
    await saveCanary(canary);

    // Initial item saved locally at T1
    const olderItem: VaultItemPayload = {
      id: 'conflict-item',
      title: 'Banking Portal',
      username: 'alice',
      password: 'PasswordV1',
      category: 'Financial',
      createdAt: '2026-01-01T10:00:00.000Z',
      updatedAt: '2026-01-01T10:00:00.000Z',
    };
    await saveVaultItem(olderItem, masterKey);

    // Prepare archive with a newer version of the same item at T2
    const newerItem: VaultItemPayload = {
      id: 'conflict-item',
      title: 'Banking Portal',
      username: 'alice',
      password: 'PasswordV2_Newer',
      category: 'Financial',
      createdAt: '2026-01-01T10:00:00.000Z',
      updatedAt: '2026-01-02T10:00:00.000Z',
    };

    // Temporarily save newer to generate encrypted blob, then re-save older locally
    await saveVaultItem(newerItem, masterKey);
    const archive = await exportEncryptedBackup();
    const serializedNewerArchive = JSON.stringify(archive);

    // Put back older locally
    await saveVaultItem(olderItem, masterKey);
    const localBefore = await getVaultItem('conflict-item', masterKey);
    expect(localBefore?.password).toBe('PasswordV1');

    // Import newer backup -> should overwrite older local record
    const result = await importEncryptedBackup(serializedNewerArchive, masterKey);
    expect(result.restored).toBe(1);

    const localAfter = await getVaultItem('conflict-item', masterKey);
    expect(localAfter?.password).toBe('PasswordV2_Newer');
  });

  it('skips older records when local vault already contains a newer revision', async () => {
    const canary = await createCanary(masterKey, testSalt);
    await saveCanary(canary);

    const olderItem: VaultItemPayload = {
      id: 'conflict-item-2',
      title: 'Streaming Account',
      username: 'bob',
      password: 'OldPassword',
      category: 'Entertainment',
      createdAt: '2026-01-01T10:00:00.000Z',
      updatedAt: '2026-01-01T10:00:00.000Z',
    };
    await saveVaultItem(olderItem, masterKey);
    const olderArchive = await exportEncryptedBackup();
    const serializedOlderArchive = JSON.stringify(olderArchive);

    // Now update local item to newer revision
    const newerItem: VaultItemPayload = {
      id: 'conflict-item-2',
      title: 'Streaming Account',
      username: 'bob',
      password: 'NewerPassword_DoNotOverwrite',
      category: 'Entertainment',
      createdAt: '2026-01-01T10:00:00.000Z',
      updatedAt: '2026-01-05T10:00:00.000Z',
    };
    await saveVaultItem(newerItem, masterKey);

    // Import older backup -> should skip since local is newer
    const result = await importEncryptedBackup(serializedOlderArchive, masterKey);
    expect(result.restored).toBe(0);
    expect(result.skipped).toBe(1);

    const currentItem = await getVaultItem('conflict-item-2', masterKey);
    expect(currentItem?.password).toBe('NewerPassword_DoNotOverwrite');
  });
});

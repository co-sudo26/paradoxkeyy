/**
 * Slice 8: End-to-End Interoperability & Security Verification Suite.
 * Fully verifies the end-to-end lifecycle specified in Section 5 of SPEC.md.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import 'fake-indexeddb/auto';

// Crypto Core
import {
  deriveMasterKey,
  createCanary,
  validateCanary,
  generateSalt,
  encryptVaultItem,
  decryptVaultItem,
  VaultItemPayload,
} from '../crypto';

// Storage Core
import {
  clearVaultDatabase,
  closeVaultDB,
  saveCanary,
  getCanary,
  saveVaultItem,
  getVaultItem,
  getAllVaultItems,
  getEncryptedRecord,
  getAllEncryptedRecords,
  putEncryptedRecord,
} from '../storage';

// Security Core
import { keyRing, VolatileKeyRing, InactivityMonitor } from '../security';

// Services
import { exportEncryptedBackup, importEncryptedBackup } from '../services/backup';

describe('Slice 8: End-to-End Interoperability & Security Verification (SPEC.md Section 5)', () => {
  const MASTER_PASSWORD = 'TestPass#2026';
  const WRONG_PASSWORD = 'WrongPassword#999';
  let salt: Uint8Array;
  let masterKey: CryptoKey;

  beforeEach(async () => {
    await clearVaultDatabase();
    keyRing.scrub();
    salt = generateSalt(16);
    masterKey = await deriveMasterKey(MASTER_PASSWORD, salt);
  });

  afterEach(() => {
    keyRing.scrub();
    closeVaultDB();
  });

  it('8.1 & 8.2: Initial vault setup, credential creation, and zero-knowledge storage verification', async () => {
    // 1. Client 1 setup: create and save canary
    const canary = await createCanary(masterKey, salt);
    await saveCanary(canary);

    const savedCanary = await getCanary();
    expect(savedCanary).not.toBeNull();
    const isMasterValid = await validateCanary(savedCanary!, masterKey);
    expect(isMasterValid).toBe(true);

    // 2. Client 1 adds entry: ProtonMail (user@pm.me, SecretKey#99)
    const protonEntry: VaultItemPayload = {
      id: 'protonmail-spec-test',
      title: 'ProtonMail',
      username: 'user@pm.me',
      password: 'SecretKey#99',
      category: 'Email',
      notes: 'Specification verification credential',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await saveVaultItem(protonEntry, masterKey, true);

    // 3. Verify record is decryptable by Client 1
    const retrieved = await getVaultItem('protonmail-spec-test', masterKey);
    expect(retrieved).not.toBeNull();
    expect(retrieved?.title).toBe('ProtonMail');
    expect(retrieved?.username).toBe('user@pm.me');
    expect(retrieved?.password).toBe('SecretKey#99');

    // 4. Zero-Knowledge Invariant (Rule 1): Check raw IndexedDB storage
    const rawStoredRecord = await getEncryptedRecord('protonmail-spec-test');
    expect(rawStoredRecord).not.toBeNull();
    expect(rawStoredRecord?.ciphertext).toBeDefined();
    expect(rawStoredRecord?.iv).toBeDefined();

    // Serialize all raw records and verify NO plaintext secrets exist
    const rawAll = await getAllEncryptedRecords(true);
    const rawDump = JSON.stringify(rawAll);
    expect(rawDump).not.toContain('ProtonMail');
    expect(rawDump).not.toContain('user@pm.me');
    expect(rawDump).not.toContain('SecretKey#99');
    expect(rawDump).not.toContain('Specification verification credential');
  });

  it('8.2: Simulates real-time multi-device cloud synchronization between Windows and Android', async () => {
    // 1. Device A (Windows) saves ProtonMail entry
    const canary = await createCanary(masterKey, salt);
    await saveCanary(canary);

    const protonEntry: VaultItemPayload = {
      id: 'shared-cred-1',
      title: 'ProtonMail',
      username: 'user@pm.me',
      password: 'SecretKey#99',
      category: 'Email',
      createdAt: '2026-03-01T10:00:00.000Z',
      updatedAt: '2026-03-01T10:00:00.000Z',
    };
    await saveVaultItem(protonEntry, masterKey, true);

    // Get encrypted record as produced on Windows
    const encryptedOnWindows = await getEncryptedRecord('shared-cred-1');
    expect(encryptedOnWindows).not.toBeNull();

    // 2. Device B (Android) connects: derives masterKey with same password and salt
    const androidMasterKey = await deriveMasterKey(MASTER_PASSWORD, salt);

    // Device B receives the encrypted record via simulated cloud sync
    const decryptedOnAndroid = await decryptVaultItem<VaultItemPayload>(
      {
        ciphertext: encryptedOnWindows!.ciphertext,
        iv: encryptedOnWindows!.iv,
      },
      androidMasterKey
    );
    expect(decryptedOnAndroid.title).toBe('ProtonMail');
    expect(decryptedOnAndroid.username).toBe('user@pm.me');
    expect(decryptedOnAndroid.password).toBe('SecretKey#99');

    // 3. Device B (Android) creates a new entry: Slack
    const slackEntry: VaultItemPayload = {
      id: 'shared-cred-2',
      title: 'Slack',
      username: 'alice@work.com',
      password: 'SlackSecretKey#456',
      category: 'Social',
      createdAt: '2026-03-01T10:05:00.000Z',
      updatedAt: '2026-03-01T10:05:00.000Z',
    };
    const encryptedSlack = await encryptVaultItem(slackEntry, androidMasterKey);

    // Simulated Firestore push from Android -> received on Windows
    await putEncryptedRecord({
      id: slackEntry.id,
      ciphertext: encryptedSlack.ciphertext,
      iv: encryptedSlack.iv,
      updatedAt: slackEntry.updatedAt,
      syncStatus: 'synced',
    });

    // Windows client reads all items and decrypts Slack automatically
    const allWindowsItems = await getAllVaultItems(masterKey);
    expect(allWindowsItems).toHaveLength(2);

    const titles = allWindowsItems.map((i) => i.title);
    expect(titles).toContain('ProtonMail');
    expect(titles).toContain('Slack');

    const slackFound = allWindowsItems.find((i) => i.title === 'Slack');
    expect(slackFound?.username).toBe('alice@work.com');
    expect(slackFound?.password).toBe('SlackSecretKey#456');
  });

  it('8.3: Verifies 10-minute inactivity auto-lock and volatile memory key scrubbing', async () => {
    vi.useFakeTimers();
    try {
      const testRing = new VolatileKeyRing();
      testRing.setKey(masterKey);
      expect(testRing.getKey()).toBe(masterKey);
      expect(testRing.isUnlocked()).toBe(true);

      let lockTriggered = false;
      const monitor = new InactivityMonitor();
      monitor.start({
        timeoutMs: 10 * 60 * 1000, // 10 minutes
        lockOnMinimize: false,
        onLock: () => {
          lockTriggered = true;
          testRing.scrub();
        },
      });

      // Advance timer 5 minutes -> should NOT lock yet
      vi.advanceTimersByTime(5 * 60 * 1000);
      expect(lockTriggered).toBe(false);
      expect(testRing.isUnlocked()).toBe(true);

      // Advance another 5 minutes + 1 millisecond -> auto-lock triggers
      vi.advanceTimersByTime(5 * 60 * 1000 + 1);
      expect(lockTriggered).toBe(true);
      expect(testRing.isUnlocked()).toBe(false);
      expect(testRing.getKey()).toBeNull();

      monitor.stop();
    } finally {
      vi.useRealTimers();
    }
  });

  it('8.4: Verifies encrypted backup export and disaster recovery import', async () => {
    // 1. Setup vault with credentials
    const canary = await createCanary(masterKey, salt);
    await saveCanary(canary);

    const cred: VaultItemPayload = {
      id: 'backup-restore-spec',
      title: 'ProtonMail',
      username: 'user@pm.me',
      password: 'SecretKey#99',
      category: 'Email',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await saveVaultItem(cred, masterKey);

    // 2. Export backup
    const backupArchive = await exportEncryptedBackup();
    expect(backupArchive.app).toBe('paradoxkey');
    expect(backupArchive.records.length).toBe(1);

    const jsonBackup = JSON.stringify(backupArchive);
    expect(jsonBackup).not.toContain('SecretKey#99');
    expect(jsonBackup).not.toContain('user@pm.me');

    // 3. Clear local storage to simulate complete disaster recovery
    await clearVaultDatabase();
    expect(await getCanary()).toBeNull();

    // 4. Import backup into clean state
    const result = await importEncryptedBackup(jsonBackup);
    expect(result.restored).toBe(1);

    // 5. Decrypt restored credential with original masterKey
    const restoredCred = await getVaultItem('backup-restore-spec', masterKey);
    expect(restoredCred).not.toBeNull();
    expect(restoredCred?.title).toBe('ProtonMail');
    expect(restoredCred?.password).toBe('SecretKey#99');
  });

  it('8.5 & 8.6: Verifies incorrect master password cleanly rejects and prevents data exposure', async () => {
    const canary = await createCanary(masterKey, salt);
    await saveCanary(canary);

    // Derive key with wrong password
    const wrongKey = await deriveMasterKey(WRONG_PASSWORD, salt);

    // 1. Canary validation fails
    const isValid = await validateCanary(canary, wrongKey);
    expect(isValid).toBe(false);

    // 2. Attempting to decrypt valid ciphertext with wrong key throws authentication tag error
    const secretPayload: VaultItemPayload = {
      id: 'confidential-record',
      title: 'Bank Account',
      username: 'finance_admin',
      password: 'SuperSecretBankPin#4499',
      category: 'Financial',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const encrypted = await encryptVaultItem(secretPayload, masterKey);

    // WebCrypto AES-GCM must strictly throw an authentication failed error on tag mismatch
    await expect(
      decryptVaultItem(encrypted, wrongKey)
    ).rejects.toThrow();
  });
});

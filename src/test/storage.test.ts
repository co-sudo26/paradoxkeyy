import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import 'fake-indexeddb/auto';
import {
  saveCanary,
  getCanary,
  setMetaItem,
  getMetaItem,
  saveVaultItem,
  getVaultItem,
  getAllVaultItems,
  deleteVaultItem,
  getEncryptedRecord,
  getAllEncryptedRecords,
  clearVaultDatabase,
  closeVaultDB,
  getPendingSyncQueue,
  dequeueSyncMutation,
} from '../storage';
import { deriveMasterKey, createCanary, generateSalt, VaultItemPayload } from '../crypto';

describe('Slice 2: Local Vault & Offline State Management', () => {
  let masterKey: CryptoKey;
  let testSalt: Uint8Array;

  beforeEach(async () => {
    await clearVaultDatabase();
    testSalt = generateSalt(16);
    masterKey = await deriveMasterKey('VaultPassphrase#2026', testSalt);
  });

  afterEach(() => {
    closeVaultDB();
  });

  describe('Vault Metadata & Canary Storage', () => {
    it('persists and retrieves canary authentication data', async () => {
      const canary = await createCanary(masterKey, testSalt);
      await saveCanary(canary);

      const retrieved = await getCanary();
      expect(retrieved).not.toBeNull();
      expect(retrieved?.canaryCiphertext).toBe(canary.canaryCiphertext);
      expect(retrieved?.canaryIv).toBe(canary.canaryIv);
      expect(retrieved?.salt).toBe(canary.salt);
    });

    it('returns null when canary has not been initialized', async () => {
      const retrieved = await getCanary();
      expect(retrieved).toBeNull();
    });

    it('stores and retrieves arbitrary client metadata settings', async () => {
      await setMetaItem('autoLockTimeoutMinutes', 15);
      const val = await getMetaItem<number>('autoLockTimeoutMinutes');
      expect(val).toBe(15);
    });
  });

  describe('Zero-Knowledge Encrypted Persistence (Security Invariant Check)', () => {
    it('stores strictly encrypted blobs without plaintext leaking into storage', async () => {
      const sensitiveItem: VaultItemPayload = {
        id: 'cred-1',
        title: 'Proton Pass',
        username: 'alice@proton.me',
        password: 'TopSecretPassword99!',
        url: 'https://mail.proton.me',
        notes: 'Secret recovery codes: 1234 5678',
        category: 'Email',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      // Save item through storage engine
      await saveVaultItem(sensitiveItem, masterKey);

      // Inspect raw encrypted record directly from IndexedDB
      const rawStoredRecord = await getEncryptedRecord('cred-1');
      expect(rawStoredRecord).not.toBeNull();
      expect(rawStoredRecord?.id).toBe('cred-1');
      expect(rawStoredRecord?.ciphertext).toBeDefined();
      expect(rawStoredRecord?.iv).toBeDefined();

      // Zero-Knowledge Invariant: Plaintext fields must NEVER be in raw stored record
      const serializedRecord = JSON.stringify(rawStoredRecord);
      expect(serializedRecord).not.toContain('TopSecretPassword99!');
      expect(serializedRecord).not.toContain('alice@proton.me');
      expect(serializedRecord).not.toContain('Secret recovery codes');
    });

    it('retrieves and decrypts stored items with correct key', async () => {
      const item: VaultItemPayload = {
        id: 'cred-github',
        title: 'GitHub',
        username: 'dev_user',
        password: 'ghp_secret_access_token_12345',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      await saveVaultItem(item, masterKey);
      const restored = await getVaultItem('cred-github', masterKey);

      expect(restored).toEqual(item);
    });

    it('retrieves all active decrypted items', async () => {
      const item1: VaultItemPayload = {
        id: 'id-1',
        title: 'Bank Account',
        username: 'bankuser',
        password: 'BankPass#1',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      const item2: VaultItemPayload = {
        id: 'id-2',
        title: 'Slack Workspace',
        username: 'slackuser',
        password: 'SlackPass#2',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      await saveVaultItem(item1, masterKey);
      await saveVaultItem(item2, masterKey);

      const allItems = await getAllVaultItems(masterKey);
      expect(allItems).toHaveLength(2);
      expect(allItems.map((i) => i.title)).toContain('Bank Account');
      expect(allItems.map((i) => i.title)).toContain('Slack Workspace');
    });

    it('soft-deletes items and excludes them from active items list', async () => {
      const item: VaultItemPayload = {
        id: 'id-to-delete',
        title: 'Temporary Service',
        username: 'temp',
        password: 'TempPassword!00',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      await saveVaultItem(item, masterKey);
      expect(await getVaultItem('id-to-delete', masterKey)).not.toBeNull();

      // Delete the item
      await deleteVaultItem('id-to-delete');

      // Should return null for active query
      expect(await getVaultItem('id-to-delete', masterKey)).toBeNull();

      const activeList = await getAllVaultItems(masterKey);
      expect(activeList.find((i) => i.id === 'id-to-delete')).toBeUndefined();

      // Raw record should be marked as isDeleted for replication sync
      const rawRecords = await getAllEncryptedRecords(true);
      const tombstone = rawRecords.find((r) => r.id === 'id-to-delete');
      expect(tombstone?.isDeleted).toBe(true);
    });
  });

  describe('Offline Sync Mutation Queue', () => {
    it('enqueues pending upserts when items are saved', async () => {
      const item: VaultItemPayload = {
        id: 'queue-test-1',
        title: 'Test Server',
        username: 'root',
        password: 'RootPassword!99',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      await saveVaultItem(item, masterKey, true);

      const queue = await getPendingSyncQueue();
      expect(queue.length).toBeGreaterThan(0);
      const queueItem = queue.find((q) => q.id === 'queue-test-1');
      expect(queueItem?.action).toBe('upsert');
      expect(queueItem?.record.ciphertext).toBeDefined();
    });

    it('enqueues pending deletes when items are deleted', async () => {
      const item: VaultItemPayload = {
        id: 'queue-test-2',
        title: 'Discarded Server',
        username: 'admin',
        password: 'AdminPassword!99',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      await saveVaultItem(item, masterKey, false);
      await deleteVaultItem('queue-test-2', true);

      const queue = await getPendingSyncQueue();
      const deleteMutation = queue.find((q) => q.id === 'queue-test-2');
      expect(deleteMutation).toBeDefined();
      expect(deleteMutation?.action).toBe('delete');
    });

    it('dequeues mutations when synced', async () => {
      const item: VaultItemPayload = {
        id: 'item-sync-processed',
        title: 'Synced Item',
        username: 'user',
        password: 'Pass',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      await saveVaultItem(item, masterKey, true);
      let queue = await getPendingSyncQueue();
      expect(queue.some((q) => q.id === 'item-sync-processed')).toBe(true);

      // Dequeue
      await dequeueSyncMutation('item-sync-processed');
      queue = await getPendingSyncQueue();
      expect(queue.some((q) => q.id === 'item-sync-processed')).toBe(false);
    });
  });
});

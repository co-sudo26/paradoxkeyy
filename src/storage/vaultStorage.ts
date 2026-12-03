/**
 * Zero-Knowledge Vault Storage Engine.
 * Manages local IndexedDB reads and writes while enforcing encryption-at-rest.
 */

import { STORES, getStore, openVaultDB } from './db';
import { EncryptedVaultRecord, VaultMetaRecord } from './types';
import { CanaryData, VaultItemPayload } from '../crypto/types';
import { encryptVaultItem, decryptVaultItem } from '../crypto/cipher';
import { enqueueSyncMutation } from './syncQueue';

const CANARY_META_KEY = 'canary_data';

// ==========================================
// Metadata & Canary Operations
// ==========================================

/**
 * Persists the encrypted CanaryData to IndexedDB metadata store.
 */
export async function saveCanary(canary: CanaryData): Promise<void> {
  const { store } = await getStore(STORES.META, 'readwrite');
  const record: VaultMetaRecord<CanaryData> = {
    key: CANARY_META_KEY,
    value: canary,
  };

  return new Promise((resolve, reject) => {
    const request = store.put(record);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

/**
 * Retrieves the stored CanaryData from IndexedDB, or null if uninitialized.
 */
export async function getCanary(): Promise<CanaryData | null> {
  const { store } = await getStore(STORES.META, 'readonly');

  return new Promise((resolve, reject) => {
    const request = store.get(CANARY_META_KEY);
    request.onsuccess = () => {
      const result = request.result as VaultMetaRecord<CanaryData> | undefined;
      resolve(result ? result.value : null);
    };
    request.onerror = () => reject(request.error);
  });
}

/**
 * Generic metadata setter.
 */
export async function setMetaItem<T>(key: string, value: T): Promise<void> {
  const { store } = await getStore(STORES.META, 'readwrite');
  const record: VaultMetaRecord<T> = { key, value };

  return new Promise((resolve, reject) => {
    const request = store.put(record);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

/**
 * Generic metadata getter.
 */
export async function getMetaItem<T>(key: string): Promise<T | null> {
  const { store } = await getStore(STORES.META, 'readonly');

  return new Promise((resolve, reject) => {
    const request = store.get(key);
    request.onsuccess = () => {
      const result = request.result as VaultMetaRecord<T> | undefined;
      resolve(result ? result.value : null);
    };
    request.onerror = () => reject(request.error);
  });
}

// ==========================================
// Encrypted Records CRUD (Encrypted at Rest)
// ==========================================

/**
 * Persists an already-encrypted vault record directly to IndexedDB.
 */
export async function putEncryptedRecord(
  record: EncryptedVaultRecord,
  enqueueForSync = true
): Promise<void> {
  const { store } = await getStore(STORES.ITEMS, 'readwrite');

  await new Promise<void>((resolve, reject) => {
    const request = store.put(record);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });

  if (enqueueForSync) {
    await enqueueSyncMutation('upsert', record);
  }
}

/**
 * Retrieves a single encrypted record by its ID.
 */
export async function getEncryptedRecord(id: string): Promise<EncryptedVaultRecord | null> {
  const { store } = await getStore(STORES.ITEMS, 'readonly');

  return new Promise((resolve, reject) => {
    const request = store.get(id);
    request.onsuccess = () => {
      resolve(request.result || null);
    };
    request.onerror = () => reject(request.error);
  });
}

/**
 * Retrieves all encrypted records from IndexedDB.
 */
export async function getAllEncryptedRecords(includeDeleted = false): Promise<EncryptedVaultRecord[]> {
  const { store } = await getStore(STORES.ITEMS, 'readonly');

  return new Promise((resolve, reject) => {
    const request = store.getAll();
    request.onsuccess = () => {
      const records = (request.result as EncryptedVaultRecord[]) || [];
      if (includeDeleted) {
        resolve(records);
      } else {
        resolve(records.filter((r) => !r.isDeleted));
      }
    };
    request.onerror = () => reject(request.error);
  });
}

/**
 * Deletes or tombstonemarks an encrypted record by ID.
 */
export async function deleteEncryptedRecord(
  id: string,
  enqueueForSync = true
): Promise<void> {
  const existing = await getEncryptedRecord(id);
  if (!existing) return;

  const tombstone: EncryptedVaultRecord = {
    ...existing,
    isDeleted: true,
    updatedAt: new Date().toISOString(),
    syncStatus: 'pending',
  };

  // Put soft-deleted record in local store for replication sync
  const { store } = await getStore(STORES.ITEMS, 'readwrite');
  await new Promise<void>((resolve, reject) => {
    const request = store.put(tombstone);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });

  if (enqueueForSync) {
    await enqueueSyncMutation('delete', tombstone);
  }
}

// ==========================================
// High-Level Zero-Knowledge CRUD (Transparent)
// ==========================================

/**
 * Encrypts and saves a plaintext vault item.
 * Security Invariant: Item is encrypted in memory before touching IndexedDB.
 */
export async function saveVaultItem(
  item: VaultItemPayload,
  key: CryptoKey,
  enqueueForSync = true
): Promise<EncryptedVaultRecord> {
  const encryptedPayload = await encryptVaultItem(item, key);
  const now = new Date().toISOString();

  const record: EncryptedVaultRecord = {
    id: item.id,
    ciphertext: encryptedPayload.ciphertext,
    iv: encryptedPayload.iv,
    updatedAt: item.updatedAt || now,
    isDeleted: false,
    syncStatus: 'pending',
  };

  await putEncryptedRecord(record, enqueueForSync);
  return record;
}

/**
 * Retrieves and decrypts a vault item by ID.
 */
export async function getVaultItem(
  id: string,
  key: CryptoKey
): Promise<VaultItemPayload | null> {
  const record = await getEncryptedRecord(id);
  if (!record || record.isDeleted) {
    return null;
  }

  return decryptVaultItem<VaultItemPayload>(
    { ciphertext: record.ciphertext, iv: record.iv },
    key
  );
}

/**
 * Retrieves and decrypts all active vault items.
 */
export async function getAllVaultItems(
  key: CryptoKey
): Promise<VaultItemPayload[]> {
  const records = await getAllEncryptedRecords(false);
  const items: VaultItemPayload[] = [];

  for (const record of records) {
    try {
      const item = await decryptVaultItem<VaultItemPayload>(
        { ciphertext: record.ciphertext, iv: record.iv },
        key
      );
      items.push(item);
    } catch (err) {
      // Corrupt or invalid record skipped without crashing the entire list
      console.warn(`[VaultStorage] Failed to decrypt record ${record.id}:`, err);
    }
  }

  return items;
}

/**
 * Deletes a vault item by ID.
 */
export async function deleteVaultItem(
  id: string,
  enqueueForSync = true
): Promise<void> {
  return deleteEncryptedRecord(id, enqueueForSync);
}

/**
 * Completely clears all stores in the vault database.
 */
export async function clearVaultDatabase(): Promise<void> {
  const db = await openVaultDB();
  const tx = db.transaction([STORES.META, STORES.ITEMS, STORES.SYNC_QUEUE], 'readwrite');
  
  tx.objectStore(STORES.META).clear();
  tx.objectStore(STORES.ITEMS).clear();
  tx.objectStore(STORES.SYNC_QUEUE).clear();

  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

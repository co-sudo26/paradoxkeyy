/**
 * Offline Sync Queue Manager.
 * Persists pending mutations to IndexedDB when offline so they can be dispatched
 * to Firebase Firestore upon reconnection.
 */

import { STORES, getStore } from './db';
import { EncryptedVaultRecord, SyncQueueItem } from './types';

/**
 * Enqueues an upsert or delete mutation for later cloud replication.
 */
export async function enqueueSyncMutation(
  action: 'upsert' | 'delete',
  record: EncryptedVaultRecord
): Promise<void> {
  const { store } = await getStore(STORES.SYNC_QUEUE, 'readwrite');
  const queueItem: SyncQueueItem = {
    id: record.id,
    action,
    record,
    enqueuedAt: Date.now(),
  };

  return new Promise((resolve, reject) => {
    const request = store.put(queueItem);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

/**
 * Retrieves all pending sync queue items ordered by insertion time.
 */
export async function getPendingSyncQueue(): Promise<SyncQueueItem[]> {
  const { store } = await getStore(STORES.SYNC_QUEUE, 'readonly');
  const index = store.index('by_enqueuedAt');

  return new Promise((resolve, reject) => {
    const request = index.getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Removes a processed mutation from the sync queue.
 */
export async function dequeueSyncMutation(id: string): Promise<void> {
  const { store } = await getStore(STORES.SYNC_QUEUE, 'readwrite');

  return new Promise((resolve, reject) => {
    const request = store.delete(id);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

/**
 * Clears all mutations from the sync queue.
 */
export async function clearSyncQueue(): Promise<void> {
  const { store } = await getStore(STORES.SYNC_QUEUE, 'readwrite');

  return new Promise((resolve, reject) => {
    const request = store.clear();
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

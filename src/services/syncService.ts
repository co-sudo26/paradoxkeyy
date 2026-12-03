/**
 * Real-Time Cloud Synchronization Engine.
 * Syncs encrypted payloads with Firebase Firestore using Last-Write-Wins (LWW) conflict resolution.
 * Strictly adheres to Zero-Knowledge Invariants (no plaintext secrets ever reach the cloud).
 */

import {
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  deleteDoc,
  onSnapshot,
  FirestoreError,
  Unsubscribe,
} from 'firebase/firestore';
import { getFirestoreDB } from './firebase';
import { EncryptedVaultRecord } from '../storage/types';
import { CanaryData } from '../crypto/types';
import {
  getPendingSyncQueue,
  dequeueSyncMutation,
  enqueueSyncMutation,
} from '../storage/syncQueue';
import {
  getEncryptedRecord,
  getAllEncryptedRecords,
  putEncryptedRecord,
} from '../storage/vaultStorage';

export type SyncState = 'synced' | 'syncing' | 'offline' | 'error';

/**
 * Encrypted cloud document schema for Firestore.
 */
export interface CloudVaultDocument {
  id: string;
  ciphertext: string;
  iv: string;
  updatedAt: string;
  userId: string;
  isDeleted: boolean;
}

type SyncStateListener = (state: SyncState) => void;

class CloudSyncService {
  private currentState: SyncState = 'offline';
  private stateListeners: Set<SyncStateListener> = new Set();
  private activeSnapshotUnsubscribe: Unsubscribe | null = null;
  private isFlushingQueue: boolean = false;

  public getStatus(): SyncState {
    return this.currentState;
  }

  public onStatusChange(listener: SyncStateListener): () => void {
    this.stateListeners.add(listener);
    listener(this.currentState);
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  private setStatus(state: SyncState): void {
    if (this.currentState !== state) {
      this.currentState = state;
      this.stateListeners.forEach((l) => l(state));
    }
  }

  /**
   * Last-Write-Wins (LWW) conflict resolution algorithm.
   * Compares ISO timestamps to resolve concurrent writes across devices.
   */
  public resolveConflict(
    localRecord: EncryptedVaultRecord | null,
    cloudRecord: CloudVaultDocument
  ): 'apply_cloud' | 'keep_local' {
    if (!localRecord) {
      return 'apply_cloud';
    }

    const localTime = new Date(localRecord.updatedAt).getTime();
    const cloudTime = new Date(cloudRecord.updatedAt).getTime();

    // Cloud record is newer
    if (cloudTime > localTime) {
      return 'apply_cloud';
    }

    // Local record is newer or identical
    return 'keep_local';
  }

  /**
   * Pushes all pending offline queue items to Firestore.
   */
  public async flushQueue(userId: string): Promise<void> {
    if (this.isFlushingQueue) return;
    this.isFlushingQueue = true;
    this.setStatus('syncing');

    try {
      const db = getFirestoreDB();
      const queue = await getPendingSyncQueue();

      for (const item of queue) {
        const docRef = doc(db, 'users', userId, 'vault_items', item.id);

        if (item.action === 'delete') {
          // Send soft-delete tombstone to cloud
          const cloudDoc: CloudVaultDocument = {
            id: item.id,
            ciphertext: item.record.ciphertext,
            iv: item.record.iv,
            updatedAt: item.record.updatedAt,
            userId,
            isDeleted: true,
          };
          await setDoc(docRef, cloudDoc);
        } else {
          // Send encrypted upsert
          const cloudDoc: CloudVaultDocument = {
            id: item.id,
            ciphertext: item.record.ciphertext,
            iv: item.record.iv,
            updatedAt: item.record.updatedAt,
            userId,
            isDeleted: false,
          };
          await setDoc(docRef, cloudDoc);
        }

        await dequeueSyncMutation(item.id);
      }

      this.setStatus('synced');
    } catch (err) {
      console.warn('[SyncService] Flush queue error (offline or network failure):', err);
      this.setStatus('offline');
    } finally {
      this.isFlushingQueue = false;
    }
  }

  /**
   * Attaches real-time snapshot listener on user's encrypted vault collection.
   */
  public startRealTimeSync(
    userId: string,
    onRemoteUpdate: () => void
  ): () => void {
    this.stopRealTimeSync();

    try {
      const db = getFirestoreDB();
      const colRef = collection(db, 'users', userId, 'vault_items');

      this.setStatus('syncing');

      this.activeSnapshotUnsubscribe = onSnapshot(
        colRef,
        async (snapshot) => {
          let updatedAny = false;

          for (const change of snapshot.docChanges()) {
            if (change.type === 'added' || change.type === 'modified') {
              const cloudData = change.doc.data() as CloudVaultDocument;
              const local = await getEncryptedRecord(cloudData.id);

              const resolution = this.resolveConflict(local, cloudData);

              if (resolution === 'apply_cloud') {
                const updatedLocalRecord: EncryptedVaultRecord = {
                  id: cloudData.id,
                  ciphertext: cloudData.ciphertext,
                  iv: cloudData.iv,
                  updatedAt: cloudData.updatedAt,
                  isDeleted: cloudData.isDeleted,
                  syncStatus: 'synced',
                };
                // Store in IndexedDB without re-enqueueing to cloud queue
                await putEncryptedRecord(updatedLocalRecord, false);
                updatedAny = true;
              }
            } else if (change.type === 'removed') {
              const local = await getEncryptedRecord(change.doc.id);
              if (local && !local.isDeleted) {
                await putEncryptedRecord({ ...local, isDeleted: true }, false);
                updatedAny = true;
              }
            }
          }

          this.setStatus('synced');

          if (updatedAny) {
            onRemoteUpdate();
          }

          // Check if we have any pending local writes to flush
          await this.flushQueue(userId);
        },
        (error: FirestoreError) => {
          console.warn('[SyncService] Firestore real-time listener error:', error.message);
          this.setStatus('offline');
        }
      );
    } catch (err) {
      console.warn('[SyncService] Could not establish Firestore real-time listener:', err);
      this.setStatus('offline');
    }

    return () => this.stopRealTimeSync();
  }

  public stopRealTimeSync(): void {
    if (this.activeSnapshotUnsubscribe) {
      this.activeSnapshotUnsubscribe();
      this.activeSnapshotUnsubscribe = null;
    }
    this.setStatus('offline');
  }
}

export const syncService = new CloudSyncService();

/**
 * Pushes the encrypted canary and salt to Firestore.
 * Zero-knowledge invariant: ONLY salt and encrypted canary ciphertext are sent.
 */
export async function pushCanaryToCloud(userId: string, canary: CanaryData): Promise<void> {
  try {
    const db = getFirestoreDB();
    const canaryDocRef = doc(db, 'users', userId, 'vault_meta', 'canary');
    await setDoc(canaryDocRef, canary);
  } catch (err) {
    console.warn('[SyncService] Failed to upload canary metadata to cloud:', err);
  }
}

/**
 * Fetches the encrypted canary and salt from Firestore if available.
 */
export async function fetchCanaryFromCloud(userId: string): Promise<CanaryData | null> {
  try {
    const db = getFirestoreDB();
    const canaryDocRef = doc(db, 'users', userId, 'vault_meta', 'canary');
    const snap = await getDoc(canaryDocRef);
    if (snap.exists()) {
      return snap.data() as CanaryData;
    }
  } catch (err) {
    console.warn('[SyncService] Could not fetch canary metadata from cloud:', err);
  }
  return null;
}

/**
 * Pushes all locally stored encrypted records into the cloud queue and flushes.
 * Ensures items created offline or before account linking are safely synced to the cloud.
 */
export async function pushAllLocalRecordsToCloud(userId: string): Promise<void> {
  try {
    const records = await getAllEncryptedRecords(true);
    for (const r of records) {
      await enqueueSyncMutation(r.isDeleted ? 'delete' : 'upsert', r);
    }
    await syncService.flushQueue(userId);
  } catch (err) {
    console.warn('[SyncService] Failed to push existing local records to cloud:', err);
  }
}

/**
 * Completely purges all cloud vault items and canary for an authenticated user.
 * Used when a user forgot their master password and chooses to reset their vault.
 */
export async function purgeCloudVault(userId: string): Promise<void> {
  try {
    const db = getFirestoreDB();
    // 1. Delete canary
    const canaryDocRef = doc(db, 'users', userId, 'vault_meta', 'canary');
    await deleteDoc(canaryDocRef);

    // 2. Delete all vault items
    const colRef = collection(db, 'users', userId, 'vault_items');
    const snap = await getDocs(colRef);
    for (const d of snap.docs) {
      await deleteDoc(d.ref);
    }
  } catch (err) {
    console.warn('[SyncService] Failed to purge cloud vault:', err);
    throw err;
  }
}

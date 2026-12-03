/**
 * Firebase / Custom Cloud DB Sync Provider for ParadoxKey (Pro / BYODB Mode)
 * Implements the SyncProvider interface using Firebase Firestore.
 */

import { SyncProvider, SyncProviderStatus } from './types';
import { EncryptedVaultRecord } from '../../storage/types';
import { CanaryData } from '../../crypto/types';
import {
  syncService,
  pushCanaryToCloud,
  fetchCanaryFromCloud,
} from '../syncService';
import { getFirebaseAuth, signOutUser } from '../firebase';
import {
  collection,
  getDocs,
  doc,
  setDoc,
} from 'firebase/firestore';
import { getFirestoreDB } from '../firebase';

export class FirebaseSyncProvider implements SyncProvider {
  readonly id = 'firebase' as const;
  readonly name = 'Firebase / Custom DB';
  readonly description = 'Real-time multi-device sync with custom Firebase Firestore project';

  private activeUserId: string | null = null;

  public setUserId(uid: string | null) {
    this.activeUserId = uid;
  }

  public getUserId(): string | null {
    if (this.activeUserId) return this.activeUserId;
    const auth = getFirebaseAuth();
    return auth.currentUser?.uid || null;
  }

  async initialize(): Promise<SyncProviderStatus> {
    const auth = getFirebaseAuth();
    const user = auth.currentUser;
    if (user?.uid) {
      this.activeUserId = user.uid;
      return {
        provider: 'firebase',
        status: 'synced',
        accountEmail: user.email || undefined,
        lastSyncedAt: new Date().toISOString(),
      };
    }

    return {
      provider: 'firebase',
      status: 'unconfigured',
      errorMessage: 'No authenticated Firebase user session.',
    };
  }

  async pushRecord(record: EncryptedVaultRecord): Promise<void> {
    const uid = this.getUserId();
    if (!uid) return;
    const db = getFirestoreDB();
    const docRef = doc(db, 'users', uid, 'vault_items', record.id);
    const cloudDoc = {
      id: record.id,
      ciphertext: record.ciphertext,
      iv: record.iv,
      updatedAt: record.updatedAt,
      userId: uid,
      isDeleted: Boolean(record.isDeleted),
    };
    await setDoc(docRef, cloudDoc);
  }

  async deleteRecord(id: string): Promise<void> {
    const uid = this.getUserId();
    if (!uid) return;
    const db = getFirestoreDB();
    const docRef = doc(db, 'users', uid, 'vault_items', id);
    const tombstone = {
      id,
      updatedAt: new Date().toISOString(),
      userId: uid,
      isDeleted: true,
    };
    await setDoc(docRef, tombstone, { merge: true });
  }

  async pullAllRecords(): Promise<EncryptedVaultRecord[]> {
    const uid = this.getUserId();
    if (!uid) return [];

    const db = getFirestoreDB();
    const vaultRef = collection(db, 'users', uid, 'vault_items');
    const snapshot = await getDocs(vaultRef);

    const records: EncryptedVaultRecord[] = [];
    snapshot.forEach((d) => {
      const data = d.data();
      if (!data.isDeleted) {
        records.push({
          id: d.id,
          ciphertext: data.ciphertext,
          iv: data.iv,
          updatedAt: data.updatedAt,
        });
      }
    });

    return records;
  }

  async pushAllRecords(records: EncryptedVaultRecord[]): Promise<void> {
    for (const record of records) {
      await this.pushRecord(record);
    }
  }

  async pushCanary(canary: CanaryData): Promise<void> {
    const uid = this.getUserId();
    if (!uid) return;
    await pushCanaryToCloud(uid, canary);
  }

  async fetchCanary(): Promise<CanaryData | null> {
    const uid = this.getUserId();
    if (!uid) return null;
    return await fetchCanaryFromCloud(uid);
  }

  subscribeToChanges(onRemoteUpdate: (records: EncryptedVaultRecord[]) => void): () => void {
    const uid = this.getUserId();
    if (!uid) return () => {};

    return syncService.startRealTimeSync(uid, async () => {
      const records = await this.pullAllRecords();
      onRemoteUpdate(records);
    });
  }

  async disconnect(): Promise<void> {
    syncService.stopRealTimeSync();
    await signOutUser();
    this.activeUserId = null;
  }

  getStatus(): SyncProviderStatus {
    const auth = getFirebaseAuth();
    const user = auth.currentUser;
    const state = syncService.getStatus();

    return {
      provider: 'firebase',
      status: user ? (state === 'synced' ? 'synced' : 'syncing') : 'unconfigured',
      accountEmail: user?.email || undefined,
    };
  }
}

export const firebaseSync = new FirebaseSyncProvider();

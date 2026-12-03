/**
 * Unified Sync Manager for ParadoxKey
 * Orchestrates Pluggable Sync Providers:
 * - 🟢 1-Click Google Drive (Easy Mode)
 * - 🟣 1-Click Microsoft OneDrive (Easy Mode)
 * - 🔵 Firebase / Custom Cloud DB (Pro / Self-Hosted Mode)
 * - ⚪ Local Offline (Air-Gapped Mode)
 */

import { SyncProvider, SyncProviderType, SyncProviderStatus } from './types';
import { googleDriveSync } from './googleDriveSync';
import { oneDriveSync } from './oneDriveSync';
import { firebaseSync } from './firebaseSync';
import { offlineSync } from './offlineSync';
import { EncryptedVaultRecord } from '../../storage/types';
import { CanaryData } from '../../crypto/types';
import {
  getAllEncryptedRecords,
  putEncryptedRecord,
  getCanary,
} from '../../storage/vaultStorage';

const ACTIVE_PROVIDER_KEY = 'paradoxkey_active_sync_provider';

class SyncManager {
  private activeProvider: SyncProviderType = 'offline';
  private listeners: Set<(status: SyncProviderStatus) => void> = new Set();
  private remoteUpdateListeners: Set<(records: EncryptedVaultRecord[]) => void> = new Set();
  private providerUnsubscribe: (() => void) | null = null;

  constructor() {
    this.loadSavedProvider();
  }

  private loadSavedProvider() {
    try {
      const saved = localStorage.getItem(ACTIVE_PROVIDER_KEY) as SyncProviderType;
      if (saved && (saved === 'google-drive' || saved === 'onedrive' || saved === 'firebase' || saved === 'offline')) {
        this.activeProvider = saved;
      }
    } catch {
      this.activeProvider = 'offline';
    }
  }

  public getActiveProviderType(): SyncProviderType {
    return this.activeProvider;
  }

  public getActiveProvider(): SyncProvider {
    if (this.activeProvider === 'google-drive') return googleDriveSync;
    if (this.activeProvider === 'onedrive') return oneDriveSync;
    if (this.activeProvider === 'firebase') return firebaseSync;
    return offlineSync;
  }

  /**
   * Initializes the active sync provider on app startup
   */
  public async initialize(userId?: string): Promise<SyncProviderStatus> {
    if (this.activeProvider === 'google-drive') {
      const status = await googleDriveSync.initialize();
      this.attachRemoteListener();
      if (status.status === 'synced') {
        await this.mergeAndSyncDriveProvider(googleDriveSync);
      }
      this.notifyStatus(status);
      return status;
    }

    if (this.activeProvider === 'onedrive') {
      const status = await oneDriveSync.initialize();
      this.attachRemoteListener();
      if (status.status === 'synced') {
        await this.mergeAndSyncDriveProvider(oneDriveSync);
      }
      this.notifyStatus(status);
      return status;
    }

    if (this.activeProvider === 'firebase') {
      if (userId) firebaseSync.setUserId(userId);
      const status = await firebaseSync.initialize();
      this.attachRemoteListener();
      this.notifyStatus(status);
      return status;
    }

    const offlineStatus = await offlineSync.initialize();
    this.notifyStatus(offlineStatus);
    return offlineStatus;
  }

  /**
   * Switches to a new sync provider (e.g., from Offline to Google Drive / OneDrive)
   */
  public async switchProvider(
    providerType: SyncProviderType,
    tokenOrConfig?: string
  ): Promise<SyncProviderStatus> {
    // Unsubscribe from existing provider
    if (this.providerUnsubscribe) {
      this.providerUnsubscribe();
      this.providerUnsubscribe = null;
    }

    this.activeProvider = providerType;
    try {
      localStorage.setItem(ACTIVE_PROVIDER_KEY, providerType);
    } catch {
      // Ignore
    }

    if (providerType === 'google-drive') {
      if (tokenOrConfig) {
        googleDriveSync.setAccessToken(tokenOrConfig);
      }
      const status = await googleDriveSync.initialize();
      this.attachRemoteListener();
      await this.mergeAndSyncDriveProvider(googleDriveSync);
      this.notifyStatus(status);
      return status;
    }

    if (providerType === 'onedrive') {
      if (tokenOrConfig) {
        oneDriveSync.setAccessToken(tokenOrConfig);
      }
      const status = await oneDriveSync.initialize();
      this.attachRemoteListener();
      await this.mergeAndSyncDriveProvider(oneDriveSync);
      this.notifyStatus(status);
      return status;
    }

    if (providerType === 'firebase') {
      const status = await firebaseSync.initialize();
      this.attachRemoteListener();
      this.notifyStatus(status);
      return status;
    }

    // Default to offline
    const status = await offlineSync.initialize();
    this.notifyStatus(status);
    return status;
  }

  /**
   * Bi-directionally merges remote Drive/OneDrive records with local IndexedDB (LWW)
   * and uploads the merged state if local has records or a canary to share.
   */
  private async mergeAndSyncDriveProvider(provider: SyncProvider): Promise<void> {
    try {
      const [remoteRecords, localRecords, remoteCanary, localCanary] = await Promise.all([
        provider.pullAllRecords(),
        getAllEncryptedRecords(true),
        provider.fetchCanary(),
        getCanary(),
      ]);

      const mergedMap = new Map<string, EncryptedVaultRecord>();
      for (const rec of localRecords) {
        mergedMap.set(rec.id, rec);
      }

      let pulledUpdates = false;
      for (const remoteRec of remoteRecords) {
        const localRec = mergedMap.get(remoteRec.id);
        if (!localRec || remoteRec.updatedAt > localRec.updatedAt) {
          mergedMap.set(remoteRec.id, remoteRec);
          await putEncryptedRecord(remoteRec);
          pulledUpdates = true;
        }
      }

      if (localCanary && !remoteCanary) {
        await provider.pushCanary(localCanary);
      }

      const mergedRecords = Array.from(mergedMap.values());
      if (mergedRecords.length > 0) {
        await provider.pushAllRecords(mergedRecords);
      }

      if (pulledUpdates) {
        this.remoteUpdateListeners.forEach((fn) => fn(mergedRecords));
      }
    } catch (e) {
      console.warn(`[SyncManager] Initial ${provider.id} sync failed:`, e);
    }
  }

  private attachRemoteListener() {
    if (this.providerUnsubscribe) {
      this.providerUnsubscribe();
      this.providerUnsubscribe = null;
    }

    if (this.activeProvider === 'google-drive') {
      this.providerUnsubscribe = googleDriveSync.subscribeToChanges(async (records) => {
        for (const record of records) {
          await putEncryptedRecord(record);
        }
        this.remoteUpdateListeners.forEach((fn) => fn(records));
      });
    } else if (this.activeProvider === 'onedrive') {
      this.providerUnsubscribe = oneDriveSync.subscribeToChanges(async (records) => {
        for (const record of records) {
          await putEncryptedRecord(record);
        }
        this.remoteUpdateListeners.forEach((fn) => fn(records));
      });
    } else if (this.activeProvider === 'firebase') {
      this.providerUnsubscribe = firebaseSync.subscribeToChanges((records) => {
        this.remoteUpdateListeners.forEach((fn) => fn(records));
      });
    }
  }

  /**
   * Pushes a single record across active provider
   */
  public async pushRecord(record: EncryptedVaultRecord, userId?: string): Promise<void> {
    try {
      if (this.activeProvider === 'google-drive') {
        await googleDriveSync.pushRecord(record);
        return;
      }
      if (this.activeProvider === 'onedrive') {
        await oneDriveSync.pushRecord(record);
        return;
      }
      if (this.activeProvider === 'firebase') {
        if (userId) firebaseSync.setUserId(userId);
        await firebaseSync.pushRecord(record);
        return;
      }
    } catch (e) {
      console.warn(`[SyncManager] pushRecord failed on ${this.activeProvider}:`, e);
    }
  }

  /**
   * Deletes a record across active provider
   */
  public async deleteRecord(id: string, userId?: string): Promise<void> {
    try {
      if (this.activeProvider === 'google-drive') {
        await googleDriveSync.deleteRecord(id);
        return;
      }
      if (this.activeProvider === 'onedrive') {
        await oneDriveSync.deleteRecord(id);
        return;
      }
      if (this.activeProvider === 'firebase') {
        if (userId) firebaseSync.setUserId(userId);
        await firebaseSync.deleteRecord(id);
        return;
      }
    } catch (e) {
      console.warn(`[SyncManager] deleteRecord failed on ${this.activeProvider}:`, e);
    }
  }

  /**
   * Stores canary across active provider
   */
  public async pushCanary(canary: CanaryData, userId?: string): Promise<void> {
    try {
      if (this.activeProvider === 'google-drive') {
        await googleDriveSync.pushCanary(canary);
        return;
      }
      if (this.activeProvider === 'onedrive') {
        await oneDriveSync.pushCanary(canary);
        return;
      }
      if (this.activeProvider === 'firebase') {
        if (userId) firebaseSync.setUserId(userId);
        await firebaseSync.pushCanary(canary);
        return;
      }
    } catch (e) {
      console.warn(`[SyncManager] pushCanary failed on ${this.activeProvider}:`, e);
    }
  }

  /**
   * Fetches canary across active provider
   */
  public async fetchCanary(userId?: string): Promise<CanaryData | null> {
    if (this.activeProvider === 'google-drive') {
      return await googleDriveSync.fetchCanary();
    }
    if (this.activeProvider === 'onedrive') {
      return await oneDriveSync.fetchCanary();
    }
    if (this.activeProvider === 'firebase') {
      if (userId) firebaseSync.setUserId(userId);
      return await firebaseSync.fetchCanary();
    }
    return null;
  }

  public onStatusChange(listener: (status: SyncProviderStatus) => void): () => void {
    this.listeners.add(listener);
    listener(this.getStatus());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public onRemoteUpdate(listener: (records: EncryptedVaultRecord[]) => void): () => void {
    this.remoteUpdateListeners.add(listener);
    return () => {
      this.remoteUpdateListeners.delete(listener);
    };
  }

  private notifyStatus(status: SyncProviderStatus) {
    this.listeners.forEach((fn) => fn(status));
  }

  public getStatus(): SyncProviderStatus {
    if (this.activeProvider === 'google-drive') {
      return googleDriveSync.getStatus();
    }
    if (this.activeProvider === 'onedrive') {
      return oneDriveSync.getStatus();
    }
    if (this.activeProvider === 'firebase') {
      return firebaseSync.getStatus();
    }
    return offlineSync.getStatus();
  }
}

export const syncManager = new SyncManager();

/**
 * Common Types and Interfaces for Pluggable Sync Providers
 * Supports 1-Click Google Drive (Easy Mode), Firebase / Custom DB (Pro Mode), and Offline Mode.
 */

import { EncryptedVaultRecord } from '../../storage/types';
import { CanaryData } from '../../crypto/types';

export type SyncProviderType = 'offline' | 'google-drive' | 'onedrive' | 'firebase';

export type SyncConnectionStatus = 'synced' | 'syncing' | 'offline' | 'error' | 'unconfigured';

export interface SyncProviderStatus {
  provider: SyncProviderType;
  status: SyncConnectionStatus;
  accountEmail?: string;
  lastSyncedAt?: string;
  errorMessage?: string;
}

export interface SyncProvider {
  readonly id: SyncProviderType;
  readonly name: string;
  readonly description: string;

  /** Initializes the provider and checks stored session/tokens */
  initialize(): Promise<SyncProviderStatus>;

  /** Pushes a single encrypted record to the provider */
  pushRecord(record: EncryptedVaultRecord): Promise<void>;

  /** Deletes an encrypted record from the provider */
  deleteRecord(id: string): Promise<void>;

  /** Pulls all encrypted records currently stored on the provider */
  pullAllRecords(): Promise<EncryptedVaultRecord[]>;

  /** Pushes all local encrypted records to the provider (for initial setup or full sync) */
  pushAllRecords(records: EncryptedVaultRecord[]): Promise<void>;

  /** Stores the vault canary on the provider */
  pushCanary(canary: CanaryData): Promise<void>;

  /** Retrieves the authoritative vault canary from the provider */
  fetchCanary(): Promise<CanaryData | null>;

  /** Subscribes to real-time remote updates, returns unsubscribe function */
  subscribeToChanges(onRemoteUpdate: (records: EncryptedVaultRecord[]) => void): () => void;

  /** Disconnects or logs out of the provider */
  disconnect(): Promise<void>;

  /** Gets current status */
  getStatus(): SyncProviderStatus;
}

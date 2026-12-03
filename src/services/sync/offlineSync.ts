/**
 * Offline Sync Provider for ParadoxKey (Air-Gapped Mode)
 * Keeps all data 100% local inside encrypted IndexedDB with zero cloud transmission.
 */

import { SyncProvider, SyncProviderStatus } from './types';
import { EncryptedVaultRecord } from '../../storage/types';
import { CanaryData } from '../../crypto/types';

export class OfflineSyncProvider implements SyncProvider {
  readonly id = 'offline' as const;
  readonly name = 'Local Offline';
  readonly description = 'Air-gapped mode: Data is stored strictly on this device with zero cloud connectivity.';

  private status: SyncProviderStatus = {
    provider: 'offline',
    status: 'offline',
  };

  async initialize(): Promise<SyncProviderStatus> {
    return this.status;
  }

  async pushRecord(_record: EncryptedVaultRecord): Promise<void> {
    // No-op: Local IndexedDB handles persistence
  }

  async deleteRecord(_id: string): Promise<void> {
    // No-op
  }

  async pullAllRecords(): Promise<EncryptedVaultRecord[]> {
    return [];
  }

  async pushAllRecords(_records: EncryptedVaultRecord[]): Promise<void> {
    // No-op
  }

  async pushCanary(_canary: CanaryData): Promise<void> {
    // No-op
  }

  async fetchCanary(): Promise<CanaryData | null> {
    return null;
  }

  subscribeToChanges(_onRemoteUpdate: (records: EncryptedVaultRecord[]) => void): () => void {
    return () => {};
  }

  async disconnect(): Promise<void> {
    // No-op
  }

  getStatus(): SyncProviderStatus {
    return this.status;
  }
}

export const offlineSync = new OfflineSyncProvider();

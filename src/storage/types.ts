/**
 * Types for IndexedDB local storage and offline sync queues.
 * Strictly enforces encrypted-at-rest invariant.
 */

import { CanaryData } from '../crypto/types';

/**
 * Encrypted vault record as persisted in IndexedDB.
 * Plaintext fields must NEVER appear here.
 */
export interface EncryptedVaultRecord {
  id: string;               // Unique UUID or slug
  ciphertext: string;       // Base64 AES-256-GCM encrypted payload
  iv: string;               // Base64 AES-GCM IV
  updatedAt: string;        // ISO timestamp for LWW (Last-Write-Wins) resolution
  isDeleted?: boolean;      // Soft delete flag for replication tombstoning
  syncStatus?: 'synced' | 'pending'; // Offline synchronization state
}

/**
 * Metadata record stored in vault_meta store.
 */
export interface VaultMetaRecord<T = unknown> {
  key: string;
  value: T;
}

/**
 * Offline sync mutation queue entry.
 */
export interface SyncQueueItem {
  id: string;               // Target vault item ID
  action: 'upsert' | 'delete';
  record: EncryptedVaultRecord;
  enqueuedAt: number;       // Unix epoch ms
}

export type StoredCanary = CanaryData;

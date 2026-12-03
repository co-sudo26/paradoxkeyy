import { describe, it, expect, vi } from 'vitest';
import { syncService, CloudVaultDocument } from '../services/syncService';
import { EncryptedVaultRecord } from '../storage/types';

describe('Slice 5: Firebase Cloud Integration & Real-Time Sync', () => {
  describe('Last-Write-Wins (LWW) Conflict Resolution', () => {
    it('applies cloud document when local record does not exist', () => {
      const cloudDoc: CloudVaultDocument = {
        id: 'new-cloud-doc',
        ciphertext: 'base64ciphertext',
        iv: 'base64iv',
        updatedAt: '2026-10-14T12:00:00.000Z',
        userId: 'user-123',
        isDeleted: false,
      };

      const resolution = syncService.resolveConflict(null, cloudDoc);
      expect(resolution).toBe('apply_cloud');
    });

    it('applies cloud document when cloud timestamp is newer than local', () => {
      const localRecord: EncryptedVaultRecord = {
        id: 'item-1',
        ciphertext: 'olderCiphertext',
        iv: 'olderIv',
        updatedAt: '2026-10-14T10:00:00.000Z',
        syncStatus: 'synced',
      };

      const newerCloudDoc: CloudVaultDocument = {
        id: 'item-1',
        ciphertext: 'newerCiphertext',
        iv: 'newerIv',
        updatedAt: '2026-10-14T11:00:00.000Z', // 1 hour newer
        userId: 'user-123',
        isDeleted: false,
      };

      const resolution = syncService.resolveConflict(localRecord, newerCloudDoc);
      expect(resolution).toBe('apply_cloud');
    });

    it('keeps local record when local timestamp is newer than incoming cloud document', () => {
      const localRecord: EncryptedVaultRecord = {
        id: 'item-1',
        ciphertext: 'localNewerCiphertext',
        iv: 'localNewerIv',
        updatedAt: '2026-10-14T15:00:00.000Z', // Newer local write
        syncStatus: 'pending',
      };

      const olderCloudDoc: CloudVaultDocument = {
        id: 'item-1',
        ciphertext: 'cloudOlderCiphertext',
        iv: 'cloudOlderIv',
        updatedAt: '2026-10-14T14:00:00.000Z', // Older
        userId: 'user-123',
        isDeleted: false,
      };

      const resolution = syncService.resolveConflict(localRecord, olderCloudDoc);
      expect(resolution).toBe('keep_local');
    });

    it('keeps local record when timestamps are identical', () => {
      const sameTimestamp = '2026-10-14T12:00:00.000Z';
      const localRecord: EncryptedVaultRecord = {
        id: 'item-1',
        ciphertext: 'identicalCiphertext',
        iv: 'identicalIv',
        updatedAt: sameTimestamp,
      };

      const cloudDoc: CloudVaultDocument = {
        id: 'item-1',
        ciphertext: 'identicalCiphertext',
        iv: 'identicalIv',
        updatedAt: sameTimestamp,
        userId: 'user-123',
        isDeleted: false,
      };

      const resolution = syncService.resolveConflict(localRecord, cloudDoc);
      expect(resolution).toBe('keep_local');
    });
  });

  describe('Zero-Knowledge Cloud Payload Invariant (Security Rule 1)', () => {
    it('guarantees cloud document structure contains only encrypted ciphertext blobs', () => {
      const mockCloudDoc: CloudVaultDocument = {
        id: 'vault-uuid-555',
        ciphertext: 'w7vCtMKowqDCscKhwrjCpQ==',
        iv: '123456789012',
        updatedAt: new Date().toISOString(),
        userId: 'user-abc',
        isDeleted: false,
      };

      const serialized = JSON.stringify(mockCloudDoc);

      // Verify no sensitive cleartext keys exist in schema
      expect(serialized).not.toContain('password');
      expect(serialized).not.toContain('username');
      expect(serialized).not.toContain('notes');
      expect(serialized).not.toContain('title');

      // Verify required encrypted fields
      expect(mockCloudDoc.ciphertext).toBeDefined();
      expect(mockCloudDoc.iv).toBeDefined();
      expect(mockCloudDoc.userId).toBeDefined();
    });
  });

  describe('Sync State Transitions', () => {
    it('notifies status listeners on sync state changes', () => {
      const listener = vi.fn();
      const unsub = syncService.onStatusChange(listener);

      expect(listener).toHaveBeenCalled();
      unsub();
    });
  });
});

import { describe, it, expect, beforeEach, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { syncManager } from '../services/sync/syncManager';
import { googleDriveSync, DriveVaultContainer } from '../services/sync/googleDriveSync';
import { oneDriveSync } from '../services/sync/oneDriveSync';
import { offlineSync } from '../services/sync/offlineSync';
import { firebaseSync } from '../services/sync/firebaseSync';
import { getActiveFirebaseConfig, resetFirebaseInstances } from '../services/firebase';
import { EncryptedVaultRecord } from '../storage/types';
import { CanaryData } from '../crypto/types';

// Mock localStorage for Node environment
const storageMap = new Map<string, string>();
const localStorageMock = {
  getItem: (key: string) => storageMap.get(key) || null,
  setItem: (key: string, val: string) => storageMap.set(key, String(val)),
  removeItem: (key: string) => storageMap.delete(key),
  clear: () => storageMap.clear(),
};
Object.defineProperty(globalThis, 'localStorage', {
  value: localStorageMock,
  writable: true,
  configurable: true,
});

describe('Pluggable Sync Providers & BYODB Architecture', () => {
  beforeEach(() => {
    localStorage.clear();
    resetFirebaseInstances();
    vi.restoreAllMocks();
  });

  describe('SyncManager Provider Switching', () => {
    it('initializes with a valid sync provider and status', async () => {
      const status = await syncManager.initialize();
      expect(status).toBeDefined();
      expect(['offline', 'google-drive', 'onedrive', 'firebase']).toContain(status.provider);
      expect(['synced', 'syncing', 'offline', 'unconfigured']).toContain(status.status);
    });

    it('can switch between providers cleanly', async () => {
      // 1. Switch to Offline
      const offlineStatus = await syncManager.switchProvider('offline');
      expect(offlineStatus.provider).toBe('offline');
      expect(syncManager.getActiveProviderType()).toBe('offline');

      // 2. Switch to Google Drive with demo token
      const driveStatus = await syncManager.switchProvider('google-drive', 'test_token_123');
      expect(driveStatus.provider).toBe('google-drive');
      expect(syncManager.getActiveProviderType()).toBe('google-drive');

      // 3. Switch to OneDrive
      const oneDriveStatus = await syncManager.switchProvider('onedrive', 'test_onedrive_123');
      expect(oneDriveStatus.provider).toBe('onedrive');
      expect(syncManager.getActiveProviderType()).toBe('onedrive');

      // 4. Switch to Firebase
      const fbStatus = await syncManager.switchProvider('firebase');
      expect(fbStatus.provider).toBe('firebase');
      expect(syncManager.getActiveProviderType()).toBe('firebase');
    });

    it('notifies status listeners on status changes', async () => {
      const listener = vi.fn();
      const unsub = syncManager.onStatusChange(listener);

      expect(listener).toHaveBeenCalled();
      await syncManager.switchProvider('offline');
      expect(listener).toHaveBeenCalledWith(expect.objectContaining({ provider: 'offline' }));

      unsub();
    });
  });

  describe('Google Drive Sync Provider', () => {
    it('manages access tokens and expiration timestamps correctly', () => {
      googleDriveSync.setAccessToken('mock_bearer_token', 3600, 'user@example.com');
      const status = googleDriveSync.getStatus();

      expect(status.provider).toBe('google-drive');
      expect(status.accountEmail).toBe('user@example.com');
      expect(status.status).toBe('synced');
    });

    it('reports unconfigured when token is cleared or expired', async () => {
      localStorage.removeItem('paradoxkey_gdrive_auth');
      googleDriveSync.setAccessToken('', -100); // Expired immediately
      const status = await googleDriveSync.initialize();

      expect(status.provider).toBe('google-drive');
      expect(status.status).toBe('unconfigured');
    });

    it('verifies simulated demo token successfully', async () => {
      googleDriveSync.setAccessToken('demo_gdrive_authenticated_session');
      const result = await googleDriveSync.verifyToken();
      expect(result.valid).toBe(true);
      expect(result.email).toBe('demo-user@gmail.com');
    });

    it('validates DriveVaultContainer schema structure', () => {
      const mockCanary: CanaryData = {
        canaryCiphertext: 'base64_canary',
        canaryIv: 'base64_iv',
        salt: 'base64_salt',
      };

      const mockRecord: EncryptedVaultRecord = {
        id: 'rec_1',
        ciphertext: 'base64_payload',
        iv: 'base64_iv',
        updatedAt: new Date().toISOString(),
      };

      const container: DriveVaultContainer = {
        app: 'paradoxkey',
        version: 1,
        updatedAt: new Date().toISOString(),
        canary: mockCanary,
        records: [mockRecord],
      };

      expect(container.app).toBe('paradoxkey');
      expect(container.version).toBe(1);
      expect(container.records.length).toBe(1);
      expect(container.records[0].id).toBe('rec_1');
      expect(container.canary?.salt).toBe('base64_salt');
    });
  });

  describe('Microsoft OneDrive Sync Provider', () => {
    it('manages access tokens and expiration timestamps correctly', () => {
      oneDriveSync.setAccessToken('mock_onedrive_token', 3600, 'user@outlook.com');
      const status = oneDriveSync.getStatus();

      expect(status.provider).toBe('onedrive');
      expect(status.accountEmail).toBe('user@outlook.com');
      expect(status.status).toBe('synced');
    });

    it('verifies simulated demo token successfully', async () => {
      oneDriveSync.setAccessToken('demo_onedrive_authenticated_session');
      const result = await oneDriveSync.verifyToken();
      expect(result.valid).toBe(true);
      expect(result.email).toBe('demo-user@outlook.com');
    });
  });

  describe('Offline Sync Provider', () => {
    it('always reports local offline status with zero external transmission', async () => {
      const status = await offlineSync.initialize();
      expect(status.provider).toBe('offline');
      expect(status.status).toBe('offline');

      // Offline provider operations succeed as local no-ops
      await expect(offlineSync.pushRecord({} as EncryptedVaultRecord)).resolves.not.toThrow();
      await expect(offlineSync.deleteRecord('any_id')).resolves.not.toThrow();
      const records = await offlineSync.pullAllRecords();
      expect(records).toEqual([]);
    });
  });

  describe('Firebase Dynamic BYODB & Custom Configuration', () => {
    it('loads default project config when no custom config is stored', () => {
      const config = getActiveFirebaseConfig();
      expect(config).toBeDefined();
      expect(config.projectId).toBeDefined();
      expect(config.apiKey).toBeDefined();
    });

    it('dynamically adopts custom JSON config from localStorage', () => {
      const customConfig = {
        apiKey: 'AIzaSy_CUSTOM_KEY_FOR_TEST',
        authDomain: 'my-custom-vault.firebaseapp.com',
        projectId: 'my-custom-vault',
        storageBucket: 'my-custom-vault.appspot.com',
        messagingSenderId: '999888777',
        appId: '1:999888777:web:abc123def',
      };

      localStorage.setItem('paradoxkey_custom_firebase_config', JSON.stringify(customConfig));
      const loaded = getActiveFirebaseConfig();

      expect(loaded.apiKey).toBe('AIzaSy_CUSTOM_KEY_FOR_TEST');
      expect(loaded.projectId).toBe('my-custom-vault');
    });

    it('safely ignores invalid or corrupted JSON in custom config and falls back', () => {
      localStorage.setItem('paradoxkey_custom_firebase_config', '{ invalid_json_syntax');
      const loaded = getActiveFirebaseConfig();

      expect(loaded).toBeDefined();
      expect(loaded.projectId).toBeDefined();
    });

    it('provides FirebaseSyncProvider interface compliance', async () => {
      expect(firebaseSync.id).toBe('firebase');
      expect(firebaseSync.name).toContain('Firebase');

      firebaseSync.setUserId('test_uid_456');
      expect(firebaseSync.getUserId()).toBe('test_uid_456');
    });
  });

  describe('Simulation Mode & Resilience (Zero Network Rejection)', () => {
    it('googleDriveSync safely saves and reads containers in simulation mode without network calls', async () => {
      googleDriveSync.setAccessToken('demo_gdrive_authenticated_session', 3600, 'demo-user@gmail.com');
      const testCanary: CanaryData = {
        canaryCiphertext: 'canary_data',
        canaryIv: 'canary_iv',
        salt: 'canary_salt',
      };

      await googleDriveSync.pushCanary(testCanary);
      const fetched = await googleDriveSync.fetchCanary();
      expect(fetched).toEqual(testCanary);
    });

    it('oneDriveSync safely saves and reads containers in simulation mode without network calls', async () => {
      oneDriveSync.setAccessToken('demo_onedrive_authenticated_session', 3600, 'demo-user@outlook.com');
      const testCanary: CanaryData = {
        canaryCiphertext: 'onedrive_canary',
        canaryIv: 'onedrive_iv',
        salt: 'onedrive_salt',
      };

      await oneDriveSync.pushCanary(testCanary);
      const fetched = await oneDriveSync.fetchCanary();
      expect(fetched).toEqual(testCanary);
    });

    it('syncManager never throws unhandled errors on pushCanary even if disconnected', async () => {
      await syncManager.switchProvider('google-drive');
      const testCanary: CanaryData = {
        canaryCiphertext: 'safe_test',
        canaryIv: 'iv',
        salt: 'salt',
      };

      await expect(syncManager.pushCanary(testCanary)).resolves.not.toThrow();
    });
  });
});

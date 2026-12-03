/**
 * 1-Click Google Drive Sync Provider for ParadoxKey (Easy Mode)
 * Uses Google Drive AppData folder (`drive.appdata` scope) for isolated, zero-knowledge sync.
 * All records are strictly encrypted with AES-256-GCM before uploading to Google Drive.
 */

import { SyncProvider, SyncProviderStatus } from './types';
import { EncryptedVaultRecord } from '../../storage/types';
import { CanaryData } from '../../crypto/types';

export interface DriveVaultContainer {
  app: 'paradoxkey';
  version: number;
  updatedAt: string;
  canary: CanaryData | null;
  records: EncryptedVaultRecord[];
}

const GDRIVE_FILE_NAME = 'paradoxkey_vault.json';
const GDRIVE_MIME_TYPE = 'application/json';
const DRIVE_STORAGE_KEY = 'paradoxkey_gdrive_auth';

interface StoredDriveAuth {
  accessToken: string;
  expiresAt: number;
  email?: string;
}

export class GoogleDriveSyncProvider implements SyncProvider {
  readonly id = 'google-drive' as const;
  readonly name = 'Google Drive';
  readonly description = '1-Click personal cloud sync to your private Google Drive AppData folder';

  private accessToken: string | null = null;
  private tokenExpiresAt: number = 0;
  private accountEmail?: string;
  private fileId: string | null = null;
  private status: SyncProviderStatus = {
    provider: 'google-drive',
    status: 'unconfigured',
  };
  private pollInterval: ReturnType<typeof setInterval> | null = null;
  private changeListeners: Array<(records: EncryptedVaultRecord[]) => void> = [];
  private lastKnownRemoteTimestamp: string = '';

  private isSimulation(): boolean {
    return this.accessToken === 'demo_gdrive_authenticated_session';
  }

  constructor() {
    this.loadStoredAuth();
  }

  private loadStoredAuth() {
    try {
      const raw = localStorage.getItem(DRIVE_STORAGE_KEY);
      if (raw) {
        const auth: StoredDriveAuth = JSON.parse(raw);
        if (auth.expiresAt > Date.now()) {
          this.accessToken = auth.accessToken;
          this.tokenExpiresAt = auth.expiresAt;
          this.accountEmail = auth.email;
          this.status = {
            provider: 'google-drive',
            status: 'synced',
            accountEmail: auth.email,
          };
        } else {
          localStorage.removeItem(DRIVE_STORAGE_KEY);
        }
      }
    } catch {
      // Ignore storage read error
    }
  }

  private saveAuth(token: string, expiresInSeconds: number, email?: string) {
    const expiresAt = Date.now() + expiresInSeconds * 1000;
    this.accessToken = token;
    this.tokenExpiresAt = expiresAt;
    this.accountEmail = email;
    this.status = {
      provider: 'google-drive',
      status: 'synced',
      accountEmail: email,
      lastSyncedAt: new Date().toISOString(),
    };

    try {
      const auth: StoredDriveAuth = {
        accessToken: token,
        expiresAt,
        email,
      };
      localStorage.setItem(DRIVE_STORAGE_KEY, JSON.stringify(auth));
    } catch {
      // Ignore
    }
  }

  /**
   * Sets token directly (useful for testing or after custom OAuth flow)
   */
  public setAccessToken(token: string, expiresIn = 3600, email?: string) {
    this.saveAuth(token, expiresIn, email);
  }

  /**
   * Verifies the Google Drive token against the real Google OAuth userinfo API.
   * Returns user email, name, and connection confirmation.
   */
  public async verifyToken(): Promise<{ valid: boolean; email?: string; name?: string; error?: string }> {
    if (!this.accessToken) {
      return { valid: false, error: 'No access token provided.' };
    }

    try {
      if (this.accessToken === 'demo_gdrive_authenticated_session') {
        return {
          valid: true,
          email: 'demo-user@gmail.com',
          name: 'Demo Google User (Simulation)',
        };
      }

      const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${this.accessToken}` },
      });

      if (!res.ok) {
        return {
          valid: false,
          error: `Google authorization failed (${res.status} ${res.statusText}). Token may be invalid or expired.`,
        };
      }

      const info = await res.json();
      if (info.email) {
        this.accountEmail = info.email;
        this.saveAuth(this.accessToken, Math.max(60, Math.floor((this.tokenExpiresAt - Date.now()) / 1000)), info.email);
      }

      return {
        valid: true,
        email: info.email,
        name: info.name,
      };
    } catch (err: unknown) {
      return {
        valid: false,
        error: err instanceof Error ? err.message : 'Network error reaching Google APIs',
      };
    }
  }

  /**
   * Initiates Google OAuth 2.0 Identity Services popup
   */
  public async requestGoogleSignIn(clientId: string): Promise<string> {
    return new Promise((resolve, reject) => {
      if (typeof window === 'undefined') return reject(new Error('Window not available'));

      const initClient = () => {
        try {
          const google = (window as unknown as { google?: any }).google;
          if (!google?.accounts?.oauth2) {
            return reject(new Error('Google Identity Services SDK failed to load.'));
          }

          const client = google.accounts.oauth2.initTokenClient({
            client_id: clientId,
            scope: 'https://www.googleapis.com/auth/drive.appdata email profile',
            callback: (response: any) => {
              if (response.error) {
                reject(new Error(response.error));
              } else if (response.access_token) {
                this.setAccessToken(response.access_token, response.expires_in || 3600);
                resolve(response.access_token);
              }
            },
          });

          client.requestAccessToken();
        } catch (e) {
          reject(e);
        }
      };

      if ((window as unknown as { google?: any }).google?.accounts?.oauth2) {
        initClient();
      } else {
        const script = document.createElement('script');
        script.src = 'https://accounts.google.com/gsi/client';
        script.async = true;
        script.onload = initClient;
        script.onerror = () => reject(new Error('Failed to load Google Identity Services SDK'));
        document.head.appendChild(script);
      }
    });
  }

  /**
   * Checks connection and loads existing file ID
   */
  async initialize(): Promise<SyncProviderStatus> {
    if (!this.accessToken || Date.now() > this.tokenExpiresAt) {
      this.status = {
        provider: 'google-drive',
        status: 'unconfigured',
      };
      return this.status;
    }

    if (this.isSimulation()) {
      this.status = {
        provider: 'google-drive',
        status: 'synced',
        accountEmail: 'demo-user@gmail.com (Simulation)',
        lastSyncedAt: new Date().toISOString(),
      };
      return this.status;
    }

    try {
      await this.findOrCreateVaultFile();
      this.status = {
        provider: 'google-drive',
        status: 'synced',
        accountEmail: this.accountEmail,
        lastSyncedAt: new Date().toISOString(),
      };
    } catch (err: unknown) {
      this.status = {
        provider: 'google-drive',
        status: 'error',
        errorMessage: err instanceof Error ? err.message : 'Failed to connect to Google Drive',
      };
    }

    return this.status;
  }

  /**
   * Finds the paradoxkey_vault.json file in appDataFolder, or returns null if none
   */
  private async findOrCreateVaultFile(): Promise<string | null> {
    if (this.isSimulation()) return 'simulated_gdrive_file_id';
    if (this.fileId) return this.fileId;
    if (!this.accessToken) return null;

    try {
      const query = encodeURIComponent(`name = '${GDRIVE_FILE_NAME}' and trashed = false`);
      const response = await fetch(
        `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${query}&fields=files(id,name,modifiedTime)`,
        {
          headers: {
            Authorization: `Bearer ${this.accessToken}`,
          },
        }
      );

      if (!response.ok) {
        throw new Error(`Google Drive API error: ${response.statusText}`);
      }

      const data = await response.json();
      if (data.files && data.files.length > 0) {
        this.fileId = data.files[0].id;
        this.lastKnownRemoteTimestamp = data.files[0].modifiedTime || '';
        return this.fileId;
      }

      return null;
    } catch (err) {
      console.warn('[GoogleDriveSync] Find file error:', err);
      return null;
    }
  }

  /**
   * Pulls the raw vault container from Google Drive
   */
  private async readContainer(): Promise<DriveVaultContainer | null> {
    if (this.isSimulation()) {
      try {
        const raw = localStorage.getItem('paradoxkey_simulated_gdrive_vault');
        return raw ? (JSON.parse(raw) as DriveVaultContainer) : null;
      } catch {
        return null;
      }
    }

    const fileId = await this.findOrCreateVaultFile();
    if (!fileId || !this.accessToken) return null;

    const response = await fetch(
      `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`,
      {
        headers: {
          Authorization: `Bearer ${this.accessToken}`,
        },
      }
    );

    if (!response.ok) {
      if (response.status === 404) return null;
      throw new Error(`Failed to download from Google Drive: ${response.statusText}`);
    }

    const json = await response.json();
    return json as DriveVaultContainer;
  }

  /**
   * Writes the full container to Google Drive
   */
  private async writeContainer(container: DriveVaultContainer): Promise<void> {
    if (!this.accessToken) {
      return; // Safe no-op if disconnected
    }

    if (this.isSimulation()) {
      try {
        localStorage.setItem('paradoxkey_simulated_gdrive_vault', JSON.stringify(container));
        this.lastKnownRemoteTimestamp = container.updatedAt;
      } catch {
        // Ignore
      }
      return;
    }

    const fileId = await this.findOrCreateVaultFile();
    const metadata = fileId
      ? {
          name: GDRIVE_FILE_NAME,
          mimeType: GDRIVE_MIME_TYPE,
        }
      : {
          name: GDRIVE_FILE_NAME,
          mimeType: GDRIVE_MIME_TYPE,
          parents: ['appDataFolder'],
        };

    const boundary = '-------314159265358979323846';
    const delimiter = `\r\n--${boundary}\r\n`;
    const closeDelimiter = `\r\n--${boundary}--`;

    const multipartRequestBody =
      delimiter +
      'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
      JSON.stringify(metadata) +
      delimiter +
      'Content-Type: application/json\r\n\r\n' +
      JSON.stringify(container) +
      closeDelimiter;

    let url = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart';
    let method = 'POST';

    if (fileId) {
      url = `https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=multipart`;
      method = 'PATCH';
    }

    const response = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartRequestBody,
    });

    if (!response.ok) {
      throw new Error(`Failed to save vault to Google Drive: ${response.statusText}`);
    }

    const result = await response.json();
    this.fileId = result.id;
    this.lastKnownRemoteTimestamp = result.modifiedTime || new Date().toISOString();
    this.status.lastSyncedAt = new Date().toISOString();
  }

  async pushRecord(record: EncryptedVaultRecord): Promise<void> {
    const container = (await this.readContainer()) || {
      app: 'paradoxkey',
      version: 1,
      updatedAt: new Date().toISOString(),
      canary: null,
      records: [],
    };

    const index = container.records.findIndex((r) => r.id === record.id);
    if (index >= 0) {
      container.records[index] = record;
    } else {
      container.records.push(record);
    }

    container.updatedAt = new Date().toISOString();
    await this.writeContainer(container);
  }

  async deleteRecord(id: string): Promise<void> {
    const container = await this.readContainer();
    if (!container) return;

    container.records = container.records.filter((r) => r.id !== id);
    container.updatedAt = new Date().toISOString();
    await this.writeContainer(container);
  }

  async pullAllRecords(): Promise<EncryptedVaultRecord[]> {
    const container = await this.readContainer();
    return container ? container.records : [];
  }

  async pushAllRecords(records: EncryptedVaultRecord[]): Promise<void> {
    const existing = await this.readContainer();
    const container: DriveVaultContainer = {
      app: 'paradoxkey',
      version: 1,
      updatedAt: new Date().toISOString(),
      canary: existing?.canary || null,
      records,
    };
    await this.writeContainer(container);
  }

  async pushCanary(canary: CanaryData): Promise<void> {
    const container = (await this.readContainer()) || {
      app: 'paradoxkey',
      version: 1,
      updatedAt: new Date().toISOString(),
      canary: null,
      records: [],
    };
    container.canary = canary;
    container.updatedAt = new Date().toISOString();
    await this.writeContainer(container);
  }

  async fetchCanary(): Promise<CanaryData | null> {
    const container = await this.readContainer();
    return container ? container.canary : null;
  }

  subscribeToChanges(onRemoteUpdate: (records: EncryptedVaultRecord[]) => void): () => void {
    this.changeListeners.push(onRemoteUpdate);

    // Periodically poll for remote Drive modifications (every 30s)
    if (!this.pollInterval) {
      this.pollInterval = setInterval(async () => {
        if (!this.accessToken || this.isSimulation()) return;
        try {
          const container = await this.readContainer();
          if (container && container.updatedAt !== this.lastKnownRemoteTimestamp) {
            this.lastKnownRemoteTimestamp = container.updatedAt;
            this.changeListeners.forEach((fn) => fn(container.records));
          }
        } catch {
          // Ignore polling errors
        }
      }, 30_000);
    }

    return () => {
      this.changeListeners = this.changeListeners.filter((fn) => fn !== onRemoteUpdate);
      if (this.changeListeners.length === 0 && this.pollInterval) {
        clearInterval(this.pollInterval);
        this.pollInterval = null;
      }
    };
  }

  async disconnect(): Promise<void> {
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
    this.accessToken = null;
    this.fileId = null;
    this.accountEmail = undefined;
    localStorage.removeItem(DRIVE_STORAGE_KEY);
    this.status = {
      provider: 'google-drive',
      status: 'unconfigured',
    };
  }

  getStatus(): SyncProviderStatus {
    return this.status;
  }
}

export const googleDriveSync = new GoogleDriveSyncProvider();

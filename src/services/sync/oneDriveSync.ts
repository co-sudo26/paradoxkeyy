/**
 * Microsoft OneDrive Sync Provider for ParadoxKey (1-Click / Personal Cloud)
 * Uses Microsoft Graph API AppFolder (`drive/special/approot`) for isolated zero-knowledge sync.
 * All records are strictly encrypted with AES-256-GCM before uploading to OneDrive.
 */

import { SyncProvider, SyncProviderStatus } from './types';
import { EncryptedVaultRecord } from '../../storage/types';
import { CanaryData } from '../../crypto/types';
import { DriveVaultContainer } from './googleDriveSync';

const ONEDRIVE_STORAGE_KEY = 'paradoxkey_onedrive_auth';
const ONEDRIVE_FILE_NAME = 'paradoxkey_vault.json';

interface StoredOneDriveAuth {
  accessToken: string;
  expiresAt: number;
  email?: string;
}

export class OneDriveSyncProvider implements SyncProvider {
  readonly id = 'onedrive' as const;
  readonly name = 'Microsoft OneDrive';
  readonly description = '1-Click personal cloud sync to your private Microsoft OneDrive AppFolder';

  private accessToken: string | null = null;
  private tokenExpiresAt: number = 0;
  private accountEmail?: string;
  private status: SyncProviderStatus = {
    provider: 'onedrive',
    status: 'unconfigured',
  };
  private changeListeners: Array<(records: EncryptedVaultRecord[]) => void> = [];

  private isSimulation(): boolean {
    return this.accessToken === 'demo_onedrive_authenticated_session';
  }

  constructor() {
    this.loadStoredAuth();
  }

  private loadStoredAuth() {
    try {
      const raw = localStorage.getItem(ONEDRIVE_STORAGE_KEY);
      if (raw) {
        const auth: StoredOneDriveAuth = JSON.parse(raw);
        if (auth.expiresAt > Date.now()) {
          this.accessToken = auth.accessToken;
          this.tokenExpiresAt = auth.expiresAt;
          this.accountEmail = auth.email;
          this.status = {
            provider: 'onedrive',
            status: 'synced',
            accountEmail: auth.email,
          };
        } else {
          localStorage.removeItem(ONEDRIVE_STORAGE_KEY);
        }
      }
    } catch {
      // Ignore
    }
  }

  private saveAuth(token: string, expiresInSeconds: number, email?: string) {
    const expiresAt = Date.now() + expiresInSeconds * 1000;
    this.accessToken = token;
    this.tokenExpiresAt = expiresAt;
    this.accountEmail = email;
    this.status = {
      provider: 'onedrive',
      status: 'synced',
      accountEmail: email,
      lastSyncedAt: new Date().toISOString(),
    };

    try {
      const auth: StoredOneDriveAuth = {
        accessToken: token,
        expiresAt,
        email,
      };
      localStorage.setItem(ONEDRIVE_STORAGE_KEY, JSON.stringify(auth));
    } catch {
      // Ignore
    }
  }

  public setAccessToken(token: string, expiresIn = 3600, email?: string) {
    this.saveAuth(token, expiresIn, email);
  }

  /**
   * Opens Microsoft OAuth 2.0 popup for real-world authentication
   */
  public async requestOneDriveSignIn(clientId: string): Promise<string> {
    return new Promise((resolve, reject) => {
      if (typeof window === 'undefined') return reject(new Error('Window not available'));
      const redirectUri = window.location.origin;
      const scope = encodeURIComponent('Files.ReadWrite.AppFolder User.Read openid email');
      const authUrl = `https://login.microsoftonline.com/common/oauth2/v2.0/authorize?client_id=${encodeURIComponent(
        clientId
      )}&response_type=token&redirect_uri=${encodeURIComponent(
        redirectUri
      )}&scope=${scope}&response_mode=fragment`;

      const width = 500;
      const height = 600;
      const left = window.screenX + (window.outerWidth - width) / 2;
      const top = window.screenY + (window.outerHeight - height) / 2;
      const popup = window.open(
        authUrl,
        'microsoft_oauth',
        `width=${width},height=${height},left=${left},top=${top}`
      );

      if (!popup) {
        return reject(new Error('Popup blocked. Please allow popups for this site.'));
      }

      const checkInterval = setInterval(() => {
        try {
          if (popup.closed) {
            clearInterval(checkInterval);
            reject(new Error('Sign-in window was closed.'));
            return;
          }

          if (popup.location.href.includes(redirectUri)) {
            const hash = popup.location.hash.substring(1);
            const params = new URLSearchParams(hash);
            const token = params.get('access_token');
            const expiresIn = params.get('expires_in');
            popup.close();
            clearInterval(checkInterval);

            if (token) {
              this.setAccessToken(token, Number(expiresIn) || 3600);
              resolve(token);
            } else {
              reject(new Error(params.get('error_description') || 'No access token returned.'));
            }
          }
        } catch {
          // Cross-origin restriction until redirected back to origin
        }
      }, 500);
    });
  }

  /**
   * Verifies the OneDrive access token against Microsoft Graph /me API
   */
  public async verifyToken(): Promise<{ valid: boolean; email?: string; name?: string; error?: string }> {
    if (!this.accessToken) {
      return { valid: false, error: 'No OneDrive access token provided.' };
    }

    try {
      if (this.accessToken === 'demo_onedrive_authenticated_session') {
        return {
          valid: true,
          email: 'demo-user@outlook.com',
          name: 'Demo Microsoft User (Simulation)',
        };
      }

      const res = await fetch('https://graph.microsoft.com/v1.0/me', {
        headers: { Authorization: `Bearer ${this.accessToken}` },
      });

      if (!res.ok) {
        return {
          valid: false,
          error: `Microsoft Graph authorization failed (${res.status} ${res.statusText}). Token may be invalid or expired.`,
        };
      }

      const data = await res.json();
      const email = data.mail || data.userPrincipalName;
      if (email) {
        this.accountEmail = email;
        this.saveAuth(this.accessToken, Math.max(60, Math.floor((this.tokenExpiresAt - Date.now()) / 1000)), email);
      }

      return {
        valid: true,
        email,
        name: data.displayName,
      };
    } catch (err: unknown) {
      return {
        valid: false,
        error: err instanceof Error ? err.message : 'Network error reaching Microsoft Graph',
      };
    }
  }

  async initialize(): Promise<SyncProviderStatus> {
    if (!this.accessToken || Date.now() > this.tokenExpiresAt) {
      this.status = {
        provider: 'onedrive',
        status: 'unconfigured',
      };
      return this.status;
    }

    if (this.isSimulation()) {
      this.status = {
        provider: 'onedrive',
        status: 'synced',
        accountEmail: 'demo-user@outlook.com (Simulation)',
        lastSyncedAt: new Date().toISOString(),
      };
      return this.status;
    }

    this.status = {
      provider: 'onedrive',
      status: 'synced',
      accountEmail: this.accountEmail,
      lastSyncedAt: new Date().toISOString(),
    };
    return this.status;
  }

  private async readContainer(): Promise<DriveVaultContainer | null> {
    if (!this.accessToken) return null;

    if (this.isSimulation()) {
      try {
        const raw = localStorage.getItem('paradoxkey_simulated_onedrive_vault');
        return raw ? (JSON.parse(raw) as DriveVaultContainer) : null;
      } catch {
        return null;
      }
    }

    try {
      const url = `https://graph.microsoft.com/v1.0/me/drive/special/approot:/${ONEDRIVE_FILE_NAME}:/content`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${this.accessToken}` },
      });

      if (!res.ok) {
        if (res.status === 404) return null;
        throw new Error(`OneDrive API error: ${res.statusText}`);
      }

      return (await res.json()) as DriveVaultContainer;
    } catch {
      return null;
    }
  }

  private async writeContainer(container: DriveVaultContainer): Promise<void> {
    if (!this.accessToken) {
      return; // Safe no-op if disconnected
    }

    if (this.isSimulation()) {
      try {
        localStorage.setItem('paradoxkey_simulated_onedrive_vault', JSON.stringify(container));
      } catch {
        // Ignore
      }
      return;
    }

    const url = `https://graph.microsoft.com/v1.0/me/drive/special/approot:/${ONEDRIVE_FILE_NAME}:/content`;
    const res = await fetch(url, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(container),
    });

    if (!res.ok) {
      throw new Error(`Failed to upload to OneDrive: ${res.statusText}`);
    }
  }

  async pushRecord(record: EncryptedVaultRecord): Promise<void> {
    let container = await this.readContainer();
    if (!container) {
      container = {
        app: 'paradoxkey',
        version: 1,
        updatedAt: new Date().toISOString(),
        canary: null,
        records: [],
      };
    }

    const idx = container.records.findIndex((r) => r.id === record.id);
    if (idx >= 0) {
      container.records[idx] = record;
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
    let container = await this.readContainer();
    if (!container) {
      container = {
        app: 'paradoxkey',
        version: 1,
        updatedAt: new Date().toISOString(),
        canary,
        records: [],
      };
    } else {
      container.canary = canary;
      container.updatedAt = new Date().toISOString();
    }
    await this.writeContainer(container);
  }

  async fetchCanary(): Promise<CanaryData | null> {
    const container = await this.readContainer();
    return container ? container.canary : null;
  }

  subscribeToChanges(onRemoteUpdate: (records: EncryptedVaultRecord[]) => void): () => void {
    this.changeListeners.push(onRemoteUpdate);
    return () => {
      this.changeListeners = this.changeListeners.filter((fn) => fn !== onRemoteUpdate);
    };
  }

  async disconnect(): Promise<void> {
    this.accessToken = null;
    this.tokenExpiresAt = 0;
    this.accountEmail = undefined;
    this.status = {
      provider: 'onedrive',
      status: 'unconfigured',
    };
    try {
      localStorage.removeItem(ONEDRIVE_STORAGE_KEY);
    } catch {
      // Ignore
    }
  }

  getStatus(): SyncProviderStatus {
    return this.status;
  }
}

export const oneDriveSync = new OneDriveSyncProvider();

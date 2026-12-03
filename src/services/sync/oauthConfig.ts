/**
 * OAuth Client ID configuration for 1-Click Personal Cloud Sync (Option 1).
 * Reads build-time environment variables (for static hosting) with optional
 * localStorage override for self-hosters testing in Advanced Settings.
 */

const env = (import.meta as unknown as { env?: Record<string, string> }).env || {};

export const GOOGLE_CLIENT_ID_KEY = 'paradoxkey_google_client_id';
export const ONEDRIVE_CLIENT_ID_KEY = 'paradoxkey_onedrive_client_id';

export function getGoogleClientId(): string {
  try {
    const saved = localStorage.getItem(GOOGLE_CLIENT_ID_KEY);
    if (saved && saved.trim()) return saved.trim();
  } catch {
    // Ignore storage errors in non-browser environments
  }
  return (env.VITE_GOOGLE_CLIENT_ID || '').trim();
}

export function getOneDriveClientId(): string {
  try {
    const saved = localStorage.getItem(ONEDRIVE_CLIENT_ID_KEY);
    if (saved && saved.trim()) return saved.trim();
  } catch {
    // Ignore storage errors in non-browser environments
  }
  return (env.VITE_ONEDRIVE_CLIENT_ID || '').trim();
}

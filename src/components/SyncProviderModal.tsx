import React, { useState } from 'react';
import {
  X,
  HardDrive,
  Database,
  CloudOff,
  CheckCircle2,
  AlertCircle,
  Shield,
  Mail,
  RefreshCw,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { syncManager } from '../services/sync/syncManager';
import { googleDriveSync } from '../services/sync/googleDriveSync';
import { SyncProviderType } from '../services/sync/types';
import { getGoogleClientId, GOOGLE_CLIENT_ID_KEY } from '../services/sync/oauthConfig';

interface SyncProviderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onProviderChanged: () => Promise<void>;
  onOpenCloudAccount?: () => void;
}

export const SyncProviderModal: React.FC<SyncProviderModalProps> = ({
  isOpen,
  onClose,
  onProviderChanged,
  onOpenCloudAccount,
}) => {
  const currentProvider = syncManager.getActiveProviderType();
  const currentStatus = syncManager.getStatus();

  const [activeTab, setActiveTab] = useState<SyncProviderType>(currentProvider);
  const [googleTokenInput, setGoogleTokenInput] = useState('');
  const [googleClientId, setGoogleClientId] = useState(() => getGoogleClientId());
  const [firebaseJsonInput, setFirebaseJsonInput] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<{ success: boolean; message: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  if (!isOpen) return null;

  // Real OAuth Popup: Google
  const handleRealGoogleSignIn = async () => {
    const activeClientId = googleClientId.trim() || getGoogleClientId();
    if (!activeClientId) {
      setShowAdvanced(true);
      setError('Google OAuth Client ID is not configured yet. Set VITE_GOOGLE_CLIENT_ID in .env (for static hosting) or paste your Client ID below.');
      return;
    }

    setIsLoading(true);
    setError(null);
    setSuccess(null);
    setVerifyResult(null);

    try {
      if (googleClientId.trim()) {
        localStorage.setItem(GOOGLE_CLIENT_ID_KEY, googleClientId.trim());
      }
      const token = await googleDriveSync.requestGoogleSignIn(activeClientId);
      await syncManager.switchProvider('google-drive', token);
      const res = await googleDriveSync.verifyToken();
      setSuccess(`Connected! Syncing encrypted vault with Google Drive (${res.email || 'active account'}).`);
      await onProviderChanged();
      setTimeout(onClose, 1500);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Google sign-in popup cancelled or failed.');
    } finally {
      setIsLoading(false);
    }
  };

  // Simulated Test Connection for Local Dev
  const handleSimulatedConnect = async (provider: 'google-drive') => {
    setIsLoading(true);
    setError(null);
    setSuccess(null);
    setVerifyResult(null);

    try {
      const token = googleTokenInput.trim() || 'demo_gdrive_authenticated_session';
      await syncManager.switchProvider(provider, token);
      setSuccess('Connected in Local Simulation mode! Vault records are encrypted and synced to simulated Google Drive storage.');
      await onProviderChanged();
      setTimeout(onClose, 1200);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Connection failed.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyGoogleDrive = async () => {
    setIsVerifying(true);
    setVerifyResult(null);
    setError(null);

    try {
      if (googleTokenInput.trim()) {
        googleDriveSync.setAccessToken(googleTokenInput.trim());
      }
      const res = await googleDriveSync.verifyToken();
      if (res.valid) {
        setVerifyResult({
          success: true,
          message: `Verified! Active Account: ${res.email || 'Connected'} (${res.name || 'User Profile'})`,
        });
      } else {
        setVerifyResult({
          success: false,
          message: res.error || 'Token invalid or expired. Please provide a valid Bearer token.',
        });
      }
    } catch (err: unknown) {
      setVerifyResult({
        success: false,
        message: err instanceof Error ? err.message : 'Verification failed.',
      });
    } finally {
      setIsVerifying(false);
    }
  };

  const handleSelectFirebase = async () => {
    setIsLoading(true);
    setError(null);
    setSuccess(null);

    try {
      if (firebaseJsonInput.trim()) {
        try {
          const parsed = JSON.parse(firebaseJsonInput);
          if (!parsed.projectId || !parsed.apiKey) {
            throw new Error('Firebase configuration JSON must contain at least projectId and apiKey.');
          }
          localStorage.setItem('paradoxkey_custom_firebase_config', firebaseJsonInput.trim());
        } catch {
          throw new Error('Invalid JSON format. Please paste valid Firebase web configuration JSON.');
        }
      }

      await syncManager.switchProvider('firebase');
      setSuccess('Connected to Firebase / Custom Database!');
      await onProviderChanged();
      setTimeout(onClose, 1000);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to configure Firebase.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSelectOffline = async () => {
    setIsLoading(true);
    try {
      await syncManager.switchProvider('offline');
      setSuccess('Switched to Local Offline mode.');
      await onProviderChanged();
      setTimeout(onClose, 800);
    } catch (err: unknown) {
      setError('Failed to switch to offline mode.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-fadeIn">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-slate-800 bg-slate-900/60">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-500/10 border border-sky-500/30 flex items-center justify-center text-sky-400">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Cloud Sync Settings</h3>
              <p className="text-xs text-slate-400">Choose where your encrypted vault syncs</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Provider Mode Selector Pills */}
        <div className="p-4 pb-0 grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveTab('google-drive');
              setVerifyResult(null);
            }}
            className={`flex flex-col items-center gap-1 p-2.5 rounded-xl border text-[11px] font-semibold transition-all cursor-pointer ${
              activeTab === 'google-drive'
                ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300 shadow-sm'
                : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            <HardDrive className="w-4 h-4 text-emerald-400" />
            <span>Google Drive</span>
            <span className="text-[8px] font-normal px-1 py-0.2 rounded-full bg-emerald-500/20 text-emerald-400">
              Easy
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('firebase');
              setVerifyResult(null);
            }}
            className={`flex flex-col items-center gap-1 p-2.5 rounded-xl border text-[11px] font-semibold transition-all cursor-pointer ${
              activeTab === 'firebase'
                ? 'bg-sky-500/10 border-sky-500/40 text-sky-300 shadow-sm'
                : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            <Database className="w-4 h-4 text-sky-400" />
            <span>Self-Hosted</span>
            <span className="text-[8px] font-normal px-1 py-0.2 rounded-full bg-sky-500/20 text-sky-400">
              BYODB
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('offline');
              setVerifyResult(null);
            }}
            className={`flex flex-col items-center gap-1 p-2.5 rounded-xl border text-[11px] font-semibold transition-all cursor-pointer ${
              activeTab === 'offline'
                ? 'bg-slate-800 border-slate-700 text-slate-200 shadow-sm'
                : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            <CloudOff className="w-4 h-4 text-slate-400" />
            <span>Offline</span>
            <span className="text-[8px] font-normal px-1 py-0.2 rounded-full bg-slate-800 text-slate-400">
              Air-Gapped
            </span>
          </button>
        </div>

        {/* Tab Content Body */}
        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          {/* Notifications */}
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {success && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
              <span>{success}</span>
            </div>
          )}
          {verifyResult && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                verifyResult.success
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              }`}
            >
              {verifyResult.success ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0" />
              )}
              <span>{verifyResult.message}</span>
            </div>
          )}

          {/* Tab 1: Google Drive (Easy Mode) */}
          {activeTab === 'google-drive' && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-emerald-950/20 border border-emerald-500/20 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Google Drive AppData Sync</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Syncs your vault using your personal Google Drive account. ParadoxKey stores an AES-256-GCM encrypted file inside Google Drive’s private hidden AppData folder.
                </p>
                <div className="text-[11px] text-slate-400 space-y-1 pt-1">
                  <div><strong>Zero-Knowledge:</strong> Google cannot read your vault data.</div>
                  <div><strong>Isolated Storage:</strong> Hidden from your regular Google Drive file list.</div>
                </div>
              </div>

              {currentProvider === 'google-drive' && (
                <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-emerald-400 flex items-center justify-between">
                  <div>
                    <span>Active Provider: <strong>Google Drive</strong></span>
                    {currentStatus.accountEmail && (
                      <span className="block text-[11px] text-slate-400 mt-0.5">
                        Account: {currentStatus.accountEmail}
                      </span>
                    )}
                  </div>
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-sm shadow-emerald-400/50" />
                </div>
              )}

              {/* Real World One-Click OAuth Button */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleRealGoogleSignIn}
                  disabled={isLoading}
                  className="flex-1 py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-lg shadow-emerald-500/20 transition-all flex items-center justify-center gap-2 active:scale-98 cursor-pointer"
                >
                  <HardDrive className="w-4 h-4" />
                  <span>Connect Google Drive (1-Click)</span>
                </button>

                {currentProvider === 'google-drive' && (
                  <button
                    type="button"
                    onClick={handleVerifyGoogleDrive}
                    disabled={isVerifying}
                    className="py-3 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs border border-slate-700 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                    title="Verify if Google authorization is valid"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 text-emerald-400 ${isVerifying ? 'animate-spin' : ''}`} />
                    <span>Verify</span>
                  </button>
                )}
              </div>

              {/* Expandable Advanced Settings (Client ID & Dev Tools) */}
              <div className="border border-slate-800/80 rounded-2xl overflow-hidden bg-slate-950/40">
                <button
                  type="button"
                  onClick={() => setShowAdvanced(!showAdvanced)}
                  className="w-full p-3 flex items-center justify-between text-xs font-semibold text-slate-400 hover:text-white transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-sky-400" />
                    <span>Self-Hosting & Developer Settings (Optional)</span>
                  </span>
                  {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>

                {showAdvanced && (
                  <div className="p-3 pt-0 space-y-3 border-t border-slate-800/60 mt-1">
                    <p className="text-[11px] text-slate-400 leading-relaxed pt-2">
                      When deploying ParadoxKey on your own domain, set <code>VITE_GOOGLE_CLIENT_ID</code> in <code>.env</code> (with scope <code>drive.appdata</code>) or paste it below.
                    </p>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-400 mb-1">
                        Google Cloud OAuth Client ID
                      </label>
                      <input
                        type="text"
                        value={googleClientId}
                        onChange={(e) => setGoogleClientId(e.target.value)}
                        placeholder="e.g. 123456789-abc.apps.googleusercontent.com"
                        className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-500 rounded-xl px-3 py-2 text-xs font-mono text-white placeholder-slate-600 outline-none transition-all"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-400 mb-1">
                        Manual Bearer Access Token (For API / curl testing)
                      </label>
                      <input
                        type="password"
                        value={googleTokenInput}
                        onChange={(e) => setGoogleTokenInput(e.target.value)}
                        placeholder="Paste ya29... bearer token"
                        className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-500 rounded-xl px-3 py-2 text-xs font-mono text-white placeholder-slate-600 outline-none transition-all"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSimulatedConnect('google-drive')}
                      disabled={isLoading}
                      className="w-full py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-[11px] font-medium transition-all cursor-pointer"
                    >
                      Developer Mode: Local Simulation / Manual Token
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Tab 2: Firebase / Custom DB (Pro Mode) */}
          {activeTab === 'firebase' && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-sky-950/20 border border-sky-500/20 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-sky-400">
                  <Database className="w-4 h-4" />
                  <span>For Developers & Self-Hosters (BYODB)</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Connect your own Google Firebase Firestore cloud database. Complete real-time multi-device instant push/pull synchronization.
                </p>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-400 mb-1 flex items-center justify-between">
                  <span>Custom Firebase Config JSON (Optional)</span>
                  <span className="text-[10px] text-slate-500">From Firebase Console</span>
                </label>
                <textarea
                  rows={4}
                  value={firebaseJsonInput}
                  onChange={(e) => setFirebaseJsonInput(e.target.value)}
                  placeholder={'{\n  "apiKey": "AIzaSy...",\n  "projectId": "my-vault-db",\n  "authDomain": "my-vault-db.firebaseapp.com"\n}'}
                  className="w-full bg-slate-950 border border-slate-800 focus:border-sky-500 rounded-xl p-3 text-xs font-mono text-white placeholder-slate-600 outline-none transition-all resize-none"
                />
              </div>

              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={handleSelectFirebase}
                  disabled={isLoading}
                  className="w-full py-3 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs shadow-lg shadow-sky-500/20 transition-all flex items-center justify-center gap-2 active:scale-98 cursor-pointer"
                >
                  <Database className="w-4 h-4" />
                  <span>Save & Connect Firebase Cloud</span>
                </button>

                {onOpenCloudAccount && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenCloudAccount();
                    }}
                    className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium text-xs transition-all flex items-center justify-center gap-2 active:scale-98 cursor-pointer"
                  >
                    <Mail className="w-4 h-4 text-sky-400" />
                    <span>Sign In / Manage Cloud Account</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Tab 4: Offline Mode */}
          {activeTab === 'offline' && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-300">
                  <CloudOff className="w-4 h-4 text-slate-400" />
                  <span>Air-Gapped Local Storage</span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  All passwords and 2FA tokens remain strictly inside your device's encrypted IndexedDB storage. Zero data leaves your computer.
                </p>
              </div>

              <button
                type="button"
                onClick={handleSelectOffline}
                disabled={isLoading}
                className="w-full py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs transition-all flex items-center justify-center gap-2 active:scale-98 cursor-pointer"
              >
                <CloudOff className="w-4 h-4" />
                <span>Switch to Local Offline Mode</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import { X, Cloud, Lock, Mail, ArrowRight, CheckCircle2, AlertCircle, LogOut, RefreshCw, UploadCloud, RotateCcw, HardDrive, ChevronRight } from 'lucide-react';
import { User } from 'firebase/auth';
import { signInWithEmail, signUpWithEmail, signOutUser, sendPasswordReset, signInWithGoogle } from '../services/firebase';
import { purgeCloudVault } from '../services/syncService';
import { clearVaultDatabase } from '../storage/vaultStorage';

interface CloudAccountModalProps {
  isOpen: boolean;
  currentUser: User | null;
  onClose: () => void;
  onAccountChanged: () => Promise<void>;
  onForceSync?: () => Promise<void>;
  onReuploadMaster?: () => Promise<void>;
  onResetAndResync?: () => Promise<void>;
  onOpenSyncProviders?: () => void;
}

export const CloudAccountModal: React.FC<CloudAccountModalProps> = ({
  isOpen,
  currentUser,
  onClose,
  onAccountChanged,
  onForceSync,
  onReuploadMaster,
  onResetAndResync,
  onOpenSyncProviders,
}) => {
  const [isRegisterMode, setIsRegisterMode] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError('Please fill in both email and cloud account password.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setIsLoading(true);
    setError(null);
    setSuccess(null);

    try {
      if (isRegisterMode) {
        await signUpWithEmail(email, password);
        setSuccess('Account created! Both devices are now linked for real-time sync.');
      } else {
        await signInWithEmail(email, password);
        setSuccess('Signed in successfully! Syncing vault in real-time.');
      }
      await onAccountChanged();
      setTimeout(() => {
        onClose();
      }, 1000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Authentication failed';
      if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password')) {
        setError('Incorrect email or cloud password.');
      } else if (msg.includes('auth/email-already-in-use')) {
        setError('This email already has an account. Please click "Sign In" instead.');
      } else if (msg.includes('auth/operation-not-allowed')) {
        setError('Email/Password sign-in is not enabled yet in your Firebase Console.');
      } else {
        setError(msg);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setIsLoading(true);
    setError(null);
    setSuccess(null);
    try {
      await signInWithGoogle();
      setSuccess('Signed in with Google successfully! Cross-device sync active.');
      await onAccountChanged();
      setTimeout(onClose, 1000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed';
      if (msg.includes('auth/popup-closed-by-user')) {
        setError('Google sign-in window was closed.');
      } else if (msg.includes('auth/operation-not-allowed') || msg.includes('auth/configuration-not-found')) {
        setError('Google Sign-In is not enabled yet in your Firebase Console (Go to Firebase Console -> Authentication -> Sign-in method -> Enable Google).');
      } else {
        setError(msg);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignOut = async () => {
    setIsLoading(true);
    try {
      await signOutUser();
      await onAccountChanged();
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Sign out failed');
    } finally {
      setIsLoading(false);
    }
  };

  const handlePurgeAndResetVault = async () => {
    if (!password) {
      setError('To reset the cloud vault for this account, please enter your Cloud Account Password below, then click "Reset Cloud Vault".');
      return;
    }

    const confirmed = window.confirm(
      `⚠️ WARNING: Resetting your cloud vault will permanently delete any previous encrypted credentials associated with ${email}.\n\nThis allows you to set a brand new Master Password.\n\nDo you want to proceed?`
    );
    if (!confirmed) return;

    setIsLoading(true);
    setError(null);
    try {
      const user = await signInWithEmail(email, password);
      await purgeCloudVault(user.uid);
      await clearVaultDatabase();
      setSuccess('Cloud vault reset successfully! You can now initialize a fresh vault with a new Master Password.');
      await onAccountChanged();
      setTimeout(() => {
        onClose();
      }, 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset cloud vault. Please check password.');
    } finally {
      setIsLoading(false);
    }
  };

  const handlePurgeLoggedInCloudVault = async () => {
    if (!currentUser?.uid) return;
    const confirmed = window.confirm(
      `⚠️ DANGER: You are about to purge and reset the cloud vault for ${currentUser.email}.\n\nBecause ParadoxKey is zero-knowledge, your old forgotten master password cannot decrypt your old items.\n\nPurging will permanently delete unrecoverable cloud items so you can create a fresh Master Password with this same email account.\n\nDo you want to proceed?`
    );
    if (!confirmed) return;

    setIsLoading(true);
    setError(null);
    try {
      await purgeCloudVault(currentUser.uid);
      await clearVaultDatabase();
      setSuccess('Cloud vault purged successfully! Closing to let you create a new Master Password.');
      await onAccountChanged();
      setTimeout(() => {
        onClose();
        window.location.reload();
      }, 1200);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to purge cloud vault.');
    } finally {
      setIsLoading(false);
    }
  };

  const isEmailUser = currentUser && !currentUser.isAnonymous && currentUser.email;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl relative overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-500/10 border border-sky-500/30 flex items-center justify-center text-sky-400">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-white">Cross-Device Cloud Sync</h3>
              <p className="text-xs text-slate-400">Sync Windows & Android seamlessly</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Switch Sync Provider Quick Link */}
        {onOpenSyncProviders && (
          <div className="mt-4">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSyncProviders();
              }}
              className="w-full py-2.5 px-3.5 rounded-xl bg-slate-950/70 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white font-medium text-xs transition-all flex items-center justify-between group cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <HardDrive className="w-4 h-4 text-emerald-400" />
                <span>Switch Provider (1-Click Google Drive or Offline)</span>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-slate-500 group-hover:translate-x-0.5 transition-transform" />
            </button>
          </div>
        )}

        {/* Status Box */}
        {isEmailUser ? (
          <div className="mt-5 space-y-4">
            <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 space-y-1.5">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>Connected to Cloud Sync</span>
              </div>
              <p className="text-slate-300">
                Logged in as: <strong className="text-white">{currentUser.email}</strong>
              </p>
              <p className="text-[11px] text-slate-400">
                Log into this same email on your Android phone to access your synced vault.
              </p>
            </div>

            {/* Sync Troubleshooting Actions */}
            <div className="space-y-2 pt-2 border-t border-slate-800">
              <span className="text-[11px] font-semibold text-slate-400 block">
                Sync Management & Troubleshooting
              </span>

              {onForceSync && (
                <button
                  type="button"
                  onClick={async () => {
                    setIsLoading(true);
                    setError(null);
                    setSuccess(null);
                    try {
                      await onForceSync();
                      setSuccess('Sync triggered successfully!');
                    } catch (e) {
                      setError('Sync failed: ' + (e instanceof Error ? e.message : 'Unknown error'));
                    } finally {
                      setIsLoading(false);
                    }
                  }}
                  disabled={isLoading}
                  className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-medium text-xs transition-all active:scale-98 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-sky-400" />
                  <span>Force Real-Time Cloud Sync</span>
                </button>
              )}

              {onReuploadMaster && (
                <button
                  type="button"
                  onClick={async () => {
                    setIsLoading(true);
                    setError(null);
                    setSuccess(null);
                    try {
                      await onReuploadMaster();
                      setSuccess('Uploaded this device\'s vault and salt as the master cloud copy!');
                    } catch (e) {
                      setError('Upload failed: ' + (e instanceof Error ? e.message : 'Unknown error'));
                    } finally {
                      setIsLoading(false);
                    }
                  }}
                  disabled={isLoading}
                  className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/30 text-sky-300 font-medium text-xs transition-all active:scale-98 cursor-pointer"
                >
                  <UploadCloud className="w-3.5 h-3.5 text-sky-400" />
                  <span>Make this Device the Master Copy (Re-upload All)</span>
                </button>
              )}

              {onResetAndResync && (
                <button
                  type="button"
                  onClick={async () => {
                    setIsLoading(true);
                    setError(null);
                    setSuccess(null);
                    try {
                      await onResetAndResync();
                      setSuccess('Local cache reset! Vault reloaded from cloud.');
                      onClose();
                    } catch (e) {
                      setError('Reset failed: ' + (e instanceof Error ? e.message : 'Unknown error'));
                    } finally {
                      setIsLoading(false);
                    }
                  }}
                  disabled={isLoading}
                  className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-300 font-medium text-xs transition-all active:scale-98 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
                  <span>Reset Local Cache & Re-download from Cloud</span>
                </button>
              )}
            </div>

            {/* Forgot Master Password / Purge Vault Recovery */}
            <div className="p-3.5 rounded-2xl bg-rose-950/20 border border-rose-500/25 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-semibold text-rose-300 block">Forgot Master Password?</span>
                  <span className="text-[11px] text-slate-400">Purge unrecoverable vault to set new password</span>
                </div>
                <button
                  type="button"
                  onClick={handlePurgeLoggedInCloudVault}
                  disabled={isLoading}
                  className="py-1.5 px-3 rounded-lg bg-rose-500 hover:bg-rose-400 text-slate-950 font-bold text-xs shadow-md transition-all cursor-pointer whitespace-nowrap active:scale-95"
                >
                  Reset Cloud Vault
                </button>
              </div>
            </div>

            <button
              onClick={handleSignOut}
              disabled={isLoading}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium text-xs transition-all active:scale-98 cursor-pointer"
            >
              <LogOut className="w-4 h-4 text-slate-400" />
              <span>Sign Out of Cloud Sync</span>
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {/* Mode Tabs */}
            <div className="flex rounded-xl bg-slate-950 p-1 border border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setIsRegisterMode(false);
                  setError(null);
                }}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                  !isRegisterMode
                    ? 'bg-sky-500 text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsRegisterMode(true);
                  setError(null);
                }}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                  isRegisterMode
                    ? 'bg-sky-500 text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Create Account
              </button>
            </div>

            {error && (
              <div className="space-y-2">
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center gap-2 text-xs text-rose-400">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{error}</span>
                </div>

                {isRegisterMode && error.includes('already has an account') && (
                  <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-300">Registered already?</span>
                      <button
                        type="button"
                        onClick={() => {
                          setIsRegisterMode(false);
                          setError(null);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-sky-500 text-slate-950 font-bold text-[11px] shadow-sm hover:bg-sky-400 transition-all cursor-pointer"
                      >
                        Switch to Sign In
                      </button>
                    </div>

                    <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between">
                      <span className="text-slate-400 text-[11px]">Forgot Master Password?</span>
                      <button
                        type="button"
                        onClick={handlePurgeAndResetVault}
                        disabled={isLoading}
                        className="px-2 py-0.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400 hover:text-rose-300 font-semibold text-[11px] transition-all cursor-pointer"
                      >
                        Reset Cloud Vault
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {success && (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center gap-2 text-xs text-emerald-400">
                <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                <span>{success}</span>
              </div>
            )}

            <p className="text-xs text-slate-400 leading-relaxed">
              Use the <strong>same email & password</strong> on your Windows PC and Android phone so both devices link to the same encrypted vault.
            </p>

            {/* Email Field */}
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-300">Account Email</label>
              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="your-name@example.com"
                  required
                  className="w-full bg-slate-950 border border-slate-800 focus:border-sky-500 focus:ring-1 focus:ring-sky-500 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-slate-600 outline-none transition-all"
                />
              </div>
            </div>

            {/* Cloud Password Field */}
            <div className="space-y-1">
              <div className="flex justify-between items-center">
                <label className="text-xs font-medium text-slate-300">Cloud Account Password</label>
                {!isRegisterMode && (
                  <button
                    type="button"
                    onClick={async () => {
                      if (!email.trim()) {
                        setError('Please enter your email above first, then click "Forgot Password".');
                        return;
                      }
                      setIsLoading(true);
                      setError(null);
                      try {
                        await sendPasswordReset(email);
                        setSuccess(`Password reset email sent to ${email.trim()}! Please check your inbox.`);
                      } catch (err) {
                        setError(err instanceof Error ? err.message : 'Failed to send password reset email.');
                      } finally {
                        setIsLoading(false);
                      }
                    }}
                    className="text-[11px] text-sky-400 hover:text-sky-300 font-medium transition-colors cursor-pointer"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  required
                  className="w-full bg-slate-950 border border-slate-800 focus:border-sky-500 focus:ring-1 focus:ring-sky-500 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-slate-600 outline-none transition-all"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full mt-2 flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:bg-slate-800 text-slate-950 font-semibold text-xs shadow-lg shadow-sky-500/20 transition-all active:scale-98 cursor-pointer"
            >
              {isLoading ? (
                <div className="w-4 h-4 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
              ) : (
                <>
                  <span>{isRegisterMode ? 'Create Cloud Account' : 'Sign In & Link Device'}</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            <div className="flex items-center gap-3 my-2 pt-1">
              <div className="h-px bg-slate-800 flex-1" />
              <span className="text-[11px] uppercase tracking-wider text-slate-500 font-medium">or continue with</span>
              <div className="h-px bg-slate-800 flex-1" />
            </div>

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={isLoading}
              className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-white font-medium text-xs transition-all active:scale-98 cursor-pointer"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
              </svg>
              <span>Continue with Google</span>
            </button>
          </form>
        )}

        <div className="mt-5 pt-4 border-t border-slate-800 text-center">
          <p className="text-[11px] text-slate-500">
            🔒 Zero-Knowledge Guarantee: Your Master Password is NEVER sent to the cloud.
          </p>
        </div>
      </div>
    </div>
  );
};

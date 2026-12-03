import React, { useState, useEffect } from 'react';
import { ShieldCheck, Eye, EyeOff, AlertCircle, ArrowRight, Fingerprint, Cloud, Mail, RotateCcw, HardDrive } from 'lucide-react';
import { User } from 'firebase/auth';
import { deriveMasterKey } from '../crypto/kdf';
import { createCanary, validateCanary } from '../crypto/canary';
import { generateSalt, base64ToUint8Array } from '../crypto/utils';
import { saveCanary, clearVaultDatabase } from '../storage/vaultStorage';
import { CanaryData } from '../crypto/types';
import { evaluatePasswordStrength } from '../utils/passwordGenerator';
import {
  isBiometricsSupported,
  isBiometricsEnrolled,
  authenticateWithBiometrics,
} from '../security';
import { signInWithEmail, signInWithGoogle } from '../services/firebase';
import { fetchCanaryFromCloud, purgeCloudVault } from '../services/syncService';
import { syncManager } from '../services/sync/syncManager';
import { googleDriveSync } from '../services/sync/googleDriveSync';
import { getGoogleClientId } from '../services/sync/oauthConfig';

interface UnlockScreenProps {
  isInitialized: boolean;
  canaryData: CanaryData | null;
  currentUser?: User | null;
  onOpenCloudAccount?: () => void;
  onResetVault?: () => Promise<void>;
  onUnlocked: (key: CryptoKey, explicitUserId?: string) => void | Promise<void>;
  onInitialized: (key: CryptoKey) => void | Promise<void>;
}

export const UnlockScreen: React.FC<UnlockScreenProps> = ({
  isInitialized,
  canaryData,
  currentUser,
  onOpenCloudAccount,
  onResetVault,
  onUnlocked,
  onInitialized,
}) => {
  const [setupMode, setSetupMode] = useState<'signin' | 'create'>('signin');
  const [isForceCreateMode, setIsForceCreateMode] = useState(false);
  const [showResetModal, setShowResetModal] = useState(false);
  const [cloudEmail, setCloudEmail] = useState('');
  const [cloudPassword, setCloudPassword] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const [canUseBiometrics, setCanUseBiometrics] = useState(false);
  const [restoredCanary, setRestoredCanary] = useState<CanaryData | null>(null);
  const [restoredDriveInfo, setRestoredDriveInfo] = useState<string | null>(null);

  const effectiveInitialized = isInitialized || !!restoredCanary;
  const activeCanary = canaryData || restoredCanary;
  const strength = evaluatePasswordStrength(password);

  useEffect(() => {
    if (isInitialized) {
      Promise.all([isBiometricsSupported(), isBiometricsEnrolled()]).then(
        ([supported, enrolled]) => {
          setCanUseBiometrics(supported && enrolled);
        }
      ).catch(() => setCanUseBiometrics(false));
    }
  }, [isInitialized]);

  const triggerShake = () => {
    setShake(true);
    setTimeout(() => setShake(false), 500);
  };

  // Flow A: Unlock existing vault on this device
  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) {
      setErrorMessage('Please enter your master password.');
      triggerShake();
      return;
    }
    if (!activeCanary) {
      setErrorMessage('Vault metadata is missing or corrupted.');
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const salt = base64ToUint8Array(activeCanary.salt);
      const derivedKey = await deriveMasterKey(password, salt);
      const isValid = await validateCanary(activeCanary, derivedKey);

      if (isValid) {
        await onUnlocked(derivedKey);
      } else {
        setErrorMessage('Incorrect master password. Access denied.');
        triggerShake();
      }
    } catch {
      setErrorMessage('Decryption error occurred. Please try again.');
      triggerShake();
    } finally {
      setIsLoading(false);
    }
  };

  // Flow B: Sign in to existing cloud vault on a fresh device
  const handleCloudSignInAndUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloudEmail.trim() || !cloudPassword) {
      setErrorMessage('Please enter your Cloud Account Email and Password.');
      triggerShake();
      return;
    }
    if (!password) {
      setErrorMessage('Please enter your Master Password.');
      triggerShake();
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const user = await signInWithEmail(cloudEmail, cloudPassword);
      const cloudCanary = await fetchCanaryFromCloud(user.uid);
      if (!cloudCanary) {
        setErrorMessage(
          'No vault found on this account yet. Please create a vault on your PC first, or switch to "Create New Vault".'
        );
        triggerShake();
        setIsLoading(false);
        return;
      }

      const salt = base64ToUint8Array(cloudCanary.salt);
      const derivedKey = await deriveMasterKey(password, salt);
      const isValid = await validateCanary(cloudCanary, derivedKey);

      if (!isValid) {
        setErrorMessage('Incorrect Master Password. Please verify and try again.');
        triggerShake();
        setIsLoading(false);
        return;
      }

      await saveCanary(cloudCanary);
      onUnlocked(derivedKey, user.uid);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Login failed';
      if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password')) {
        setErrorMessage('Invalid cloud account email or password.');
      } else if (msg.includes('auth/user-not-found')) {
        setErrorMessage('No account found with this email. Please check spelling or create a new vault.');
      } else {
        setErrorMessage(msg);
      }
      triggerShake();
    } finally {
      setIsLoading(false);
    }
  };

  // Flow B2: Google Account Sign In & Unlock
  const handleCloudGoogleSignIn = async () => {
    if (!password) {
      setErrorMessage('Please enter your Vault Master Password below first to decrypt your vault.');
      triggerShake();
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const user = await signInWithGoogle();
      const cloudCanary = await fetchCanaryFromCloud(user.uid);
      if (!cloudCanary) {
        setErrorMessage('No cloud vault found for this Google account yet. Switch to "Create New Vault" to create one.');
        triggerShake();
        return;
      }

      const salt = base64ToUint8Array(cloudCanary.salt);
      const derivedKey = await deriveMasterKey(password, salt);
      const isValid = await validateCanary(cloudCanary, derivedKey);

      if (!isValid) {
        setErrorMessage('Incorrect Master Password. Please verify and try again.');
        triggerShake();
        return;
      }

      await saveCanary(cloudCanary);
      await onUnlocked(derivedKey, user.uid);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed';
      if (msg.includes('auth/popup-closed-by-user')) {
        setErrorMessage('Google sign-in popup was closed.');
      } else if (msg.includes('auth/operation-not-allowed') || msg.includes('auth/configuration-not-found')) {
        setErrorMessage('Google Sign-In is not enabled yet in your Firebase Console (Authentication -> Sign-in method -> Google).');
      } else {
        setErrorMessage(msg);
      }
      triggerShake();
    } finally {
      setIsLoading(false);
    }
  };

  // Flow B3: 1-Click Google Drive Restore on fresh device
  const handleGoogleDriveRestore = async () => {
    const clientId = getGoogleClientId();
    if (!clientId) {
      setErrorMessage(
        'Google OAuth Client ID is not configured yet. Set VITE_GOOGLE_CLIENT_ID in .env (for static hosting) or configure it in Cloud Sync Settings.'
      );
      triggerShake();
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const token = await googleDriveSync.requestGoogleSignIn(clientId);
      await syncManager.switchProvider('google-drive', token);
      const remoteCanary = await googleDriveSync.fetchCanary();

      if (!remoteCanary) {
        setErrorMessage(
          'Connected to Google Drive, but no existing vault was found. Switch to "Create New Vault" to initialize one.'
        );
        triggerShake();
        return;
      }

      await saveCanary(remoteCanary);
      const info = await googleDriveSync.verifyToken();

      setRestoredCanary(remoteCanary);
      setRestoredDriveInfo(`Google Drive${info.email ? ` (${info.email})` : ''}`);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Google Drive connection failed.');
      triggerShake();
    } finally {
      setIsLoading(false);
    }
  };

  // Flow C: Biometric unlock
  const handleBiometricUnlock = async () => {
    if (!canaryData) return;
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const salt = base64ToUint8Array(canaryData.salt);
      const derivedKey = await authenticateWithBiometrics(salt);

      if (derivedKey) {
        onUnlocked(derivedKey);
      } else {
        setErrorMessage('Biometric verification cancelled. Please enter master password.');
      }
    } catch {
      setErrorMessage('Biometric authentication failed. Falling back to master password.');
    } finally {
      setIsLoading(false);
    }
  };

  // Flow D: Create brand new vault on this device
  const handleInitialize = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password || password.length < 8) {
      setErrorMessage('Master password must be at least 8 characters long.');
      triggerShake();
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match. Please verify.');
      triggerShake();
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    try {
      if (onResetVault) {
        await onResetVault();
      }
      const salt = generateSalt(16);
      const masterKey = await deriveMasterKey(password, salt);
      const newCanary = await createCanary(masterKey, salt);
      await saveCanary(newCanary);

      await onInitialized(masterKey);
    } catch (err) {
      console.error('[UnlockScreen] Initialization failed:', err);
      setErrorMessage(err instanceof Error ? err.message : 'Failed to initialize vault storage.');
      triggerShake();
    } finally {
      setIsLoading(false);
    }
  };

  // Flow E: Confirm Full Reset of local & cloud vault
  const handleConfirmFullReset = async () => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      if (currentUser?.uid) {
        await purgeCloudVault(currentUser.uid);
      }
      await clearVaultDatabase();
      if (onResetVault) {
        await onResetVault();
      }
      setShowResetModal(false);
      setIsForceCreateMode(true);
      setPassword('');
      setConfirmPassword('');
      setErrorMessage(null);
    } catch {
      setErrorMessage('Failed to reset vault. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const isCreatingMode = (!effectiveInitialized && setupMode === 'create') || isForceCreateMode;
  const isSignInMode = !effectiveInitialized && setupMode === 'signin' && !isForceCreateMode;

  return (
    <div className="min-h-screen bg-[#060807] flex flex-col justify-center items-center p-4 relative overflow-hidden">
      <div className="pointer-events-none fixed inset-0">
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[520px] h-[360px] bg-emerald-500/10 rounded-full blur-[130px]" />
      </div>
      <div
        className={`glass-card rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl relative overflow-hidden transition-all duration-300 z-10 ${
          shake ? 'animate-bounce' : ''
        }`}
      >
        <div className="absolute top-0 right-0 w-40 h-40 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* Shield Icon Header */}
        <div className="flex flex-col items-center text-center mb-6">
          <img
            src="/logo.png"
            alt="ParadoxKey"
            className="h-16 w-auto object-contain mb-3 rounded-xl"
          />
          <h2 className="text-2xl font-bold tracking-tight text-white">
            {isCreatingMode
              ? 'Create ParadoxKey Vault'
              : isSignInMode
              ? 'Restore Existing Vault'
              : 'Unlock ParadoxKey'}
          </h2>
          <p className="text-xs text-slate-400 mt-1.5 max-w-xs">
            {isCreatingMode
              ? 'Create a master password. This password stays on your device and never touches any server.'
              : isSignInMode
              ? 'Connect your personal Google Drive in 1 click, then enter your Master Password.'
              : 'Enter your master password or use biometrics to decrypt your zero-knowledge vault.'}
          </p>
        </div>

        {/* Restored Personal Cloud Banner */}
        {restoredDriveInfo && (
          <div className="mb-5 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2.5">
            <HardDrive className="w-4 h-4 text-emerald-400 flex-shrink-0" />
            <span>
              Found vault in <strong>{restoredDriveInfo}</strong>! Enter your Master Password below to unlock.
            </span>
          </div>
        )}

        {/* Warning Note if creating a new vault over an existing one */}
        {isForceCreateMode && isInitialized && (
          <div className="mb-5 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-amber-200">Starting fresh with a new vault</p>
              <p className="text-[11px] text-amber-400/90 mt-0.5">
                Creating a new master password will replace the local database on this browser. Ensure previous vaults are backed up.
              </p>
            </div>
          </div>
        )}

        {/* Error Notification with Direct Reset Vault Button */}
        {errorMessage && (
          <div className="mb-5 space-y-2.5 animate-fadeIn">
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center gap-2.5 text-xs text-rose-400">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{errorMessage}</span>
            </div>

            <button
              type="button"
              onClick={() => setShowResetModal(true)}
              className="w-full p-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-xs text-rose-300 font-semibold transition-all flex items-center justify-between cursor-pointer group active:scale-98 shadow-sm"
            >
              <div className="flex items-center gap-2">
                <RotateCcw className="w-4 h-4 text-rose-400" />
                <span>Forgot Master Password?</span>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-rose-500 text-slate-950 font-bold text-[11px] group-hover:bg-rose-400 shadow-sm">
                {currentUser && !currentUser.isAnonymous ? '[Reset Cloud Vault]' : '[Reset Vault]'}
              </span>
            </button>
          </div>
        )}

        {/* Biometric Quick-Unlock Button */}
        {isInitialized && !isForceCreateMode && canUseBiometrics && (
          <div className="mb-5">
            <button
              type="button"
              onClick={handleBiometricUnlock}
              disabled={isLoading}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700/90 border border-sky-500/30 text-sky-300 font-semibold text-xs transition-all active:scale-98 shadow-md cursor-pointer"
            >
              <Fingerprint className="w-4 h-4 text-sky-400" />
              <span>Unlock with Windows Hello / Fingerprint</span>
            </button>
            <div className="flex items-center gap-3 my-4">
              <div className="h-px bg-slate-800 flex-1" />
              <span className="text-[11px] uppercase tracking-wider text-slate-500 font-medium">or enter password</span>
              <div className="h-px bg-slate-800 flex-1" />
            </div>
          </div>
        )}

        {/* If fresh device (!effectiveInitialized): Mode Switcher */}
        {!effectiveInitialized && (
          <div className="flex rounded-xl bg-slate-950 p-1 border border-slate-800 mb-5">
            <button
              type="button"
              onClick={() => {
                setSetupMode('signin');
                setIsForceCreateMode(false);
                setErrorMessage(null);
              }}
              className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                setupMode === 'signin' && !isForceCreateMode
                  ? 'bg-sky-500 text-slate-950 shadow-md font-bold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Restore Existing Vault
            </button>
            <button
              type="button"
              onClick={() => {
                setSetupMode('create');
                setIsForceCreateMode(false);
                setErrorMessage(null);
              }}
              className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                setupMode === 'create' || isForceCreateMode
                  ? 'bg-sky-500 text-slate-950 shadow-md font-bold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Create New Vault
            </button>
          </div>
        )}

        {/* 1-Click Personal Cloud Restore (Google Drive) on Fresh Device */}
        {isSignInMode && (
          <div className="mb-5 space-y-2.5">
            <button
              type="button"
              onClick={handleGoogleDriveRestore}
              disabled={isLoading}
              className="w-full py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-lg shadow-emerald-500/20 transition-all flex items-center justify-center gap-2 active:scale-98 cursor-pointer"
            >
              <HardDrive className="w-4 h-4" />
              <span>Restore from Google Drive (1-Click)</span>
            </button>

            <div className="flex items-center gap-3 pt-2">
              <div className="h-px bg-slate-800 flex-1" />
              <span className="text-[10px] uppercase tracking-wider text-slate-500 font-medium">
                or self-hosted (BYODB)
              </span>
              <div className="h-px bg-slate-800 flex-1" />
            </div>
          </div>
        )}

        {/* Cloud Account Status Indicator */}
        {effectiveInitialized && !isForceCreateMode && (
          <div className="mb-4 flex items-center justify-between p-3 rounded-xl bg-slate-950/80 border border-slate-800 text-xs">
            <div className="flex items-center gap-2 text-slate-300">
              <Cloud className="w-4 h-4 text-sky-400 flex-shrink-0" />
              <div className="flex flex-col">
                <span className="font-medium text-slate-200 truncate max-w-[190px]">
                  {restoredDriveInfo
                    ? restoredDriveInfo
                    : currentUser && !currentUser.isAnonymous && currentUser.email
                    ? currentUser.email
                    : 'Cloud Sync: Not Linked'}
                </span>
                <span className="text-[10px] text-slate-500">
                  {restoredDriveInfo || (currentUser && !currentUser.isAnonymous)
                    ? 'Cross-device sync active'
                    : 'Connect Google Drive'}
                </span>
              </div>
            </div>
            {onOpenCloudAccount && (
              <button
                type="button"
                onClick={onOpenCloudAccount}
                className="px-2.5 py-1 rounded-lg bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/30 text-sky-400 font-medium text-[11px] transition-all cursor-pointer"
              >
                {restoredDriveInfo || (currentUser && !currentUser.isAnonymous) ? 'Sync' : 'Link Drive'}
              </button>
            )}
          </div>
        )}

        {/* FORM */}
        <form
          onSubmit={
            isCreatingMode
              ? handleInitialize
              : isSignInMode
              ? handleCloudSignInAndUnlock
              : handleUnlock
          }
          className="space-y-4"
        >
          {/* Cloud Account Fields */}
          {isSignInMode && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Cloud Account Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                  <input
                    type="email"
                    value={cloudEmail}
                    onChange={(e) => setCloudEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full bg-slate-950 border border-slate-800 focus:border-sky-500 focus:ring-1 focus:ring-sky-500 rounded-xl pl-10 pr-4 py-3 text-sm text-white placeholder-slate-600 outline-none transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Cloud Account Password
                </label>
                <input
                  type="password"
                  value={cloudPassword}
                  onChange={(e) => setCloudPassword(e.target.value)}
                  placeholder="••••••••••••••••"
                  className="w-full bg-slate-950 border border-slate-800 focus:border-sky-500 focus:ring-1 focus:ring-sky-500 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-600 outline-none transition-all"
                />
              </div>

              <div className="flex items-center gap-3 my-2">
                <div className="h-px bg-slate-800 flex-1" />
                <span className="text-[11px] uppercase tracking-wider text-slate-500 font-medium">Vault Master Password</span>
                <div className="h-px bg-slate-800 flex-1" />
              </div>
            </>
          )}

          {/* Master Password Field */}
          <div>
            <div className="flex justify-between items-center mb-1.5">
              <label className="text-xs font-medium text-slate-300">
                {isCreatingMode ? 'Create Master Password' : 'Master Password'}
              </label>
              {isCreatingMode && (
                <span className="text-[10px] text-slate-500">Min 8 characters</span>
              )}
            </div>

            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••••••"
                className="w-full bg-slate-950 border border-slate-800 focus:border-sky-500 focus:ring-1 focus:ring-sky-500 rounded-xl pl-4 pr-11 py-3 text-sm text-white placeholder-slate-600 outline-none transition-all"
                autoFocus
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors p-1 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {/* Password Strength Meter */}
            {isCreatingMode && password.length > 0 && (
              <div className="mt-2.5 space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">Security:</span>
                  <span style={{ color: strength.color }} className="font-medium">
                    {strength.label}
                  </span>
                </div>
                <div className="w-full h-1 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full transition-all duration-300"
                    style={{
                      width: `${strength.score}%`,
                      backgroundColor: strength.color,
                    }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Confirm Password (Only on create new vault) */}
          {isCreatingMode && (
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Confirm Master Password
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••••••••••"
                className="w-full bg-slate-950 border border-slate-800 focus:border-sky-500 focus:ring-1 focus:ring-sky-500 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-600 outline-none transition-all"
              />
            </div>
          )}

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isLoading}
            className="w-full mt-2 flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:bg-zinc-800 disabled:text-zinc-500 text-slate-950 font-semibold text-sm shadow-lg shadow-sky-500/20 transition-all active:scale-98 cursor-pointer"
          >
            {isLoading ? (
              <div className="w-5 h-5 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
            ) : (
              <>
                <span>
                  {isCreatingMode
                    ? 'Create ParadoxKey Vault'
                    : isSignInMode
                    ? 'Sign In & Decrypt'
                    : 'Unlock ParadoxKey'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>

          {isSignInMode && (
            <>
              <div className="flex items-center gap-3 my-2 pt-1">
                <div className="h-px bg-slate-800 flex-1" />
                <span className="text-[11px] uppercase tracking-wider text-slate-500 font-medium">or continue with</span>
                <div className="h-px bg-slate-800 flex-1" />
              </div>

              <button
                type="button"
                onClick={handleCloudGoogleSignIn}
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
            </>
          )}

          {/* Cancel button when in forced create mode */}
          {isForceCreateMode && (
            <button
              type="button"
              onClick={() => {
                setIsForceCreateMode(false);
                setPassword('');
                setConfirmPassword('');
                setErrorMessage(null);
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs transition-all active:scale-98 cursor-pointer"
            >
              Cancel & Return to Unlock
            </button>
          )}

          {/* Reset Vault / Start Fresh Button */}
          {effectiveInitialized && !isForceCreateMode && (
            <div className="pt-3 text-center border-t border-slate-800/80">
              <button
                type="button"
                onClick={() => setShowResetModal(true)}
                className="text-xs text-slate-400 hover:text-rose-400 font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5 py-1 px-3 rounded-lg hover:bg-rose-500/10 border border-transparent hover:border-rose-500/20"
              >
                <RotateCcw className="w-3.5 h-3.5 text-rose-400" />
                <span>Forgot Master Password?</span>
                <span className="font-bold underline text-rose-400 hover:text-rose-300">
                  {currentUser && !currentUser.isAnonymous ? '[Reset Cloud Vault]' : '[Reset Vault]'}
                </span>
              </button>
            </div>
          )}
        </form>

        {/* Security Invariant Footer */}
        <div className="mt-6 pt-5 border-t border-slate-800/80 flex items-center justify-center gap-2 text-xs text-slate-500">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>Client-Side AES-256-GCM • Zero-Knowledge</span>
        </div>
      </div>

      {/* Reset Vault Confirmation Modal */}
      {showResetModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400">
              <RotateCcw className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">
                {currentUser?.email ? 'Reset Cloud Vault & Start Fresh' : 'Reset Vault & Start Fresh'}
              </h3>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                Because ParadoxKey is zero-knowledge, forgotten master passwords cannot be recovered by anyone.
              </p>
            </div>

            {currentUser?.email && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300">
                You are currently linked as <strong>{currentUser.email}</strong>. Resetting will purge the old unrecoverable cloud vault for this account so you can set a brand new Master Password.
              </div>
            )}

            <div className="space-y-2 pt-2">
              <button
                type="button"
                onClick={handleConfirmFullReset}
                disabled={isLoading}
                className="w-full py-3 px-4 rounded-xl bg-rose-500 hover:bg-rose-400 text-slate-950 font-bold text-xs shadow-lg shadow-rose-500/20 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-98"
              >
                <span>
                  {currentUser?.email ? 'Yes, Purge Cloud Vault & Create New Password' : 'Yes, Reset Vault & Create New Password'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowResetModal(false)}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs transition-all cursor-pointer active:scale-98"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

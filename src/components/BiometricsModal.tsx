import React, { useState, useEffect } from 'react';
import { X, Fingerprint, ShieldCheck, AlertCircle, Check } from 'lucide-react';
import {
  isBiometricsSupported,
  isBiometricsEnrolled,
  registerBiometricCredential,
  disableBiometrics,
} from '../security/biometrics';
import { getCanary } from '../storage/vaultStorage';
import { base64ToUint8Array } from '../crypto/utils';

interface BiometricsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const BiometricsModal: React.FC<BiometricsModalProps> = ({ isOpen, onClose }) => {
  const [isSupported, setIsSupported] = useState<boolean | null>(null);
  const [isEnrolled, setIsEnrolled] = useState<boolean>(false);
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      Promise.all([isBiometricsSupported(), isBiometricsEnrolled()])
        .then(([supported, enrolled]) => {
          setIsSupported(supported);
          setIsEnrolled(enrolled);
        })
        .catch(() => {
          setIsSupported(false);
          setIsEnrolled(false);
        });
      setPassword('');
      setError(null);
      setSuccess(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) {
      setError('Please enter your master password to authorize enrollment.');
      return;
    }

    setIsLoading(true);
    setError(null);
    setSuccess(null);

    try {
      const canary = await getCanary();
      if (!canary) {
        throw new Error('Vault is not properly initialized');
      }

      const salt = base64ToUint8Array(canary.salt);
      await registerBiometricCredential(password, salt);
      setIsEnrolled(true);
      setSuccess('Windows Hello / Fingerprint enrolled successfully!');
      setPassword('');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Biometric enrollment failed';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDisable = async () => {
    setIsLoading(true);
    try {
      await disableBiometrics();
      setIsEnrolled(false);
      setSuccess('Biometric unlock disabled.');
    } catch {
      setError('Failed to disable biometric unlock.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl relative overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-sky-500/10 border border-sky-500/30 flex items-center justify-center text-sky-400">
              <Fingerprint className="w-4 h-4" />
            </div>
            <h3 className="text-base font-semibold text-slate-100">Biometric Quick-Unlock</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Status Badges */}
        <div className="mt-5 space-y-3">
          <div className="flex items-center justify-between p-3 rounded-xl bg-slate-950 border border-slate-800">
            <span className="text-xs text-slate-300">Platform Authenticator:</span>
            <span
              className={`text-xs px-2.5 py-0.5 rounded-full font-mono font-medium ${
                isSupported
                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                  : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
              }`}
            >
              {isSupported ? 'WINDOWS HELLO / FINGERPRINT READY' : 'NOT DETECTED'}
            </span>
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-slate-950 border border-slate-800">
            <span className="text-xs text-slate-300">Biometric Enrollment:</span>
            <span
              className={`text-xs px-2.5 py-0.5 rounded-full font-mono font-medium ${
                isEnrolled
                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                  : 'bg-slate-800 text-slate-400 border border-slate-700'
              }`}
            >
              {isEnrolled ? 'ENROLLED & ACTIVE' : 'NOT ENROLLED'}
            </span>
          </div>
        </div>

        {/* Alerts */}
        {error && (
          <div className="mt-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center gap-2 text-xs text-rose-400">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="mt-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center gap-2 text-xs text-emerald-400">
            <Check className="w-4 h-4 flex-shrink-0" />
            <span>{success}</span>
          </div>
        )}

        {/* Actions */}
        <div className="mt-5 pt-4 border-t border-slate-800">
          {isEnrolled ? (
            <div className="space-y-3">
              <p className="text-xs text-slate-400">
                You can unlock your vault without typing your master password by using Windows Hello, Touch ID, or Android Biometric prompt.
              </p>
              <button
                type="button"
                onClick={handleDisable}
                disabled={isLoading}
                className="w-full py-2.5 px-4 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-semibold transition-all active:scale-98"
              >
                {isLoading ? 'Processing...' : 'Disable Biometric Unlock'}
              </button>
            </div>
          ) : (
            <form onSubmit={handleEnroll} className="space-y-3">
              <p className="text-xs text-slate-400">
                Enter your master password once to register Windows Hello / Fingerprint on this device.
              </p>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Confirm Master Password"
                className="w-full bg-slate-950 border border-slate-800 focus:border-sky-500 focus:ring-1 focus:ring-sky-500 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-600 outline-none transition-all"
              />
              <button
                type="submit"
                disabled={isLoading || !isSupported}
                className="w-full py-2.5 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-xs font-semibold shadow-lg shadow-sky-500/20 transition-all active:scale-98"
              >
                {isLoading ? 'Waiting for Authenticator...' : 'Enroll Windows Hello / Fingerprint'}
              </button>
            </form>
          )}
        </div>

        <div className="mt-5 pt-3 border-t border-slate-800/80 flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          <span>FIDO2 / WebAuthn Hardware Security</span>
        </div>
      </div>
    </div>
  );
};

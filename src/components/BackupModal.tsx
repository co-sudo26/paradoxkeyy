import React, { useState, useRef } from 'react';
import { X, Download, Upload, ShieldCheck, AlertCircle, Check, FileJson } from 'lucide-react';
import { exportEncryptedBackup, importEncryptedBackup, BackupImportResult } from '../services/backup';

interface BackupModalProps {
  isOpen: boolean;
  masterKey?: CryptoKey | null;
  onClose: () => void;
  onRestored: () => Promise<void>;
}

export const BackupModal: React.FC<BackupModalProps> = ({
  isOpen,
  masterKey,
  onClose,
  onRestored,
}) => {
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<BackupImportResult | null>(null);
  const [exportSuccess, setExportSuccess] = useState(false);
  const [pendingBackupJson, setPendingBackupJson] = useState<string | null>(null);
  const [backupPassword, setBackupPassword] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleExport = async () => {
    setIsExporting(true);
    setError(null);
    setExportSuccess(false);

    try {
      await exportEncryptedBackup();
      setExportSuccess(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to export backup archive');
    } finally {
      setIsExporting(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsImporting(true);
    setError(null);
    setImportResult(null);

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const text = event.target?.result as string;
        const result = await importEncryptedBackup(text, masterKey ?? undefined);
        setImportResult(result);
        setPendingBackupJson(null);
        setBackupPassword('');
        await onRestored();
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Import failed';
        if (msg.includes('Password mismatch')) {
          setPendingBackupJson(event.target?.result as string);
          setError(null);
        } else {
          setError(msg);
        }
      } finally {
        setIsImporting(false);
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
      }
    };

    reader.onerror = () => {
      setError('Could not read the selected backup file');
      setIsImporting(false);
    };

    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl relative overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-sky-500/10 border border-sky-500/30 flex items-center justify-center text-sky-400">
              <FileJson className="w-4 h-4" />
            </div>
            <h3 className="text-base font-semibold text-slate-100">Encrypted Backup & Recovery</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Notifications */}
        {error && (
          <div className="mt-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center gap-2 text-xs text-rose-400">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {exportSuccess && (
          <div className="mt-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center gap-2 text-xs text-emerald-400">
            <Check className="w-4 h-4 flex-shrink-0" />
            <span>Encrypted backup downloaded successfully.</span>
          </div>
        )}

        {importResult && (
          <div className="mt-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center gap-2 text-xs text-emerald-400">
            <Check className="w-4 h-4 flex-shrink-0" />
            <span>
              Restored {importResult.restored} entries ({importResult.skipped} skipped/up-to-date).
            </span>
          </div>
        )}

        {pendingBackupJson && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!backupPassword) return;
              setIsImporting(true);
              setError(null);
              try {
                const result = await importEncryptedBackup(
                  pendingBackupJson,
                  masterKey ?? undefined,
                  backupPassword
                );
                setImportResult(result);
                setPendingBackupJson(null);
                setBackupPassword('');
                await onRestored();
              } catch (err: unknown) {
                setError(err instanceof Error ? err.message : 'Failed to unlock backup');
              } finally {
                setIsImporting(false);
              }
            }}
            className="mt-4 p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-3"
          >
            <p className="text-xs text-amber-200 leading-relaxed">
              This backup was created with a different vault salt or password. Enter the <strong>Master Password</strong> for this backup file to re-encrypt and restore it:
            </p>
            <input
              type="password"
              value={backupPassword}
              onChange={(e) => setBackupPassword(e.target.value)}
              placeholder="Enter backup Master Password"
              autoFocus
              required
              className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 outline-none"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={isImporting}
                className="flex-1 py-2 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer transition-all"
              >
                {isImporting ? 'Restoring...' : 'Unlock & Restore Backup'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPendingBackupJson(null);
                  setBackupPassword('');
                }}
                className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Section 1: Export */}
        <div className="mt-5 p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
            <Download className="w-4 h-4 text-sky-400" />
            <span>Export Encrypted Backup</span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Download a portable timestamped JSON file. All credentials are fully AES-256-GCM encrypted. Only your master password can decrypt this file.
          </p>
          <button
            type="button"
            onClick={handleExport}
            disabled={isExporting}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 transition-all active:scale-98"
          >
            {isExporting ? 'Generating Backup...' : 'Download Encrypted File'}
          </button>
        </div>

        {/* Section 2: Import */}
        <div className="mt-4 p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
            <Upload className="w-4 h-4 text-sky-400" />
            <span>Import & Merge Backup</span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Restore credentials from an existing `.json` backup file. Entries are merged with Last-Write-Wins timestamps.
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isImporting}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/30 text-xs font-medium text-sky-300 transition-all active:scale-98"
          >
            {isImporting ? 'Restoring Records...' : 'Select Backup JSON File'}
          </button>
        </div>

        {/* Security Invariant Footer */}
        <div className="mt-5 pt-3 border-t border-slate-800/80 flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          <span>Zero-Knowledge Preservation Guaranteed</span>
        </div>
      </div>
    </div>
  );
};

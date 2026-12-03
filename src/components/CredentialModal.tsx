import React, { useState, useEffect } from 'react';
import {
  X,
  Eye,
  EyeOff,
  Sparkles,
  Trash2,
  Globe,
  User,
  Key,
  FileText,
  Tag,
  Shield,
  Clock,
  ChevronDown,
  ChevronUp,
  Camera,
} from 'lucide-react';
import { VaultItemPayload, TotpAlgorithm } from '../crypto/types';
import { parseOtpAuthUri } from '../crypto/totp';
import { TotpBadge } from './TotpBadge';
import { PasswordGeneratorModal } from './PasswordGeneratorModal';
import { QrScannerModal } from './QrScannerModal';
import { DEFAULT_CATEGORIES, getAllCategories, addCustomCategory } from '../utils/categories';

export const CATEGORIES = DEFAULT_CATEGORIES;

interface CredentialModalProps {
  isOpen: boolean;
  item: VaultItemPayload | null; // null for creating new
  onClose: () => void;
  onSave: (item: VaultItemPayload) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

export const CredentialModal: React.FC<CredentialModalProps> = ({
  isOpen,
  item,
  onClose,
  onSave,
  onDelete,
}) => {
  const [title, setTitle] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [url, setUrl] = useState('');
  const [category, setCategory] = useState('Logins');
  const [notes, setNotes] = useState('');
  const [totpSecret, setTotpSecret] = useState('');
  const [totpIssuer, setTotpIssuer] = useState('');
  const [totpDigits, setTotpDigits] = useState<number>(6);
  const [totpPeriod, setTotpPeriod] = useState<number>(30);
  const [totpAlgorithm, setTotpAlgorithm] = useState<TotpAlgorithm>('SHA-1');
  const [showTotpSection, setShowTotpSection] = useState(false);
  const [isQrScannerOpen, setIsQrScannerOpen] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showGenerator, setShowGenerator] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (item) {
      setTitle(item.title || '');
      setUsername(item.username || '');
      setPassword(item.password === '2FA-ONLY' ? '' : item.password || '');
      setUrl(item.url || '');
      setCategory(item.category || (item.totpSecret ? '2FA / Authenticator' : 'Logins'));
      setNotes(item.notes || '');
      setTotpSecret(item.totpSecret || '');
      setTotpIssuer(item.totpIssuer || '');
      setTotpDigits(item.totpDigits || 6);
      setTotpPeriod(item.totpPeriod || 30);
      setTotpAlgorithm(item.totpAlgorithm || 'SHA-1');
      setShowTotpSection(Boolean(item.totpSecret) || item.category === '2FA / Authenticator');
    } else {
      setTitle('');
      setUsername('');
      setPassword('');
      setUrl('');
      setCategory('Logins');
      setNotes('');
      setTotpSecret('');
      setTotpIssuer('');
      setTotpDigits(6);
      setTotpPeriod(30);
      setTotpAlgorithm('SHA-1');
      setShowTotpSection(false);
    }
    setShowPassword(false);
    setShowDeleteConfirm(false);
    setError(null);
  }, [item, isOpen]);

  if (!isOpen) return null;

  const handleTotpInputChange = (value: string) => {
    const trimmed = value.trim();
    if (trimmed.toLowerCase().startsWith('otpauth://')) {
      try {
        const parsed = parseOtpAuthUri(trimmed);
        setTotpSecret(parsed.secret);
        if (parsed.issuer && !title) setTitle(parsed.issuer);
        if (parsed.account && !username) setUsername(parsed.account);
        if (parsed.digits) setTotpDigits(parsed.digits);
        if (parsed.period) setTotpPeriod(parsed.period);
        if (parsed.algorithm) setTotpAlgorithm(parsed.algorithm);
        if (category === 'Logins') setCategory('2FA / Authenticator');
        setError(null);
        return;
      } catch (err: unknown) {
        if (err instanceof Error) setError(err.message);
      }
    }
    setTotpSecret(trimmed.toUpperCase().replace(/\s/g, ''));
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!title.trim()) {
      setError('Title is required');
      return;
    }

    const isAuthOnly = category === '2FA / Authenticator' || Boolean(totpSecret.trim());
    if (!password && !isAuthOnly) {
      setError('Password is required (or provide a 2FA Authenticator secret)');
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      const now = new Date().toISOString();
      const cleanSecret = totpSecret.trim().toUpperCase().replace(/[\s\-]/g, '');

      const payload: VaultItemPayload = {
        id: item?.id || `item_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
        title: title.trim(),
        username: username.trim(),
        password: password || '2FA-ONLY',
        url: url.trim() || undefined,
        category,
        notes: notes.trim() || undefined,
        totpSecret: cleanSecret || undefined,
        totpIssuer: totpIssuer.trim() || undefined,
        totpDigits: totpDigits || 6,
        totpPeriod: totpPeriod || 30,
        totpAlgorithm: totpAlgorithm || 'SHA-1',
        createdAt: item?.createdAt || now,
        updatedAt: now,
      };

      await onSave(payload);
      onClose();
    } catch (err) {
      setError('Failed to save credential to encrypted vault.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!item?.id || !onDelete) return;
    setIsDeleting(true);
    try {
      await onDelete(item.id);
      onClose();
    } catch {
      setError('Failed to delete credential.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between p-5 border-b border-slate-800 bg-slate-900/50">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-sky-500/10 border border-sky-500/30 flex items-center justify-center text-sky-400">
                <Shield className="w-5 h-5" />
              </div>
              <h3 className="text-base font-semibold text-slate-100">
                {item && item.id
                  ? (category === '2FA / Authenticator' ? 'Edit 2FA Authenticator' : 'Edit Credential')
                  : (category === '2FA / Authenticator' ? 'Add 2FA Authenticator' : 'Add New Credential')}
              </h3>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Form Content */}
          <div
            className="p-6 space-y-4 overflow-y-auto flex-1"
            data-lpignore="true"
            data-1p-ignore="true"
            data-bwignore="true"
            data-form-type="other"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                handleSubmit();
              }
            }}
          >
            {error && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-400">
                {error}
              </div>
            )}

            {/* Title & Category */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Title *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. ProtonMail, GitHub"
                  autoComplete="off"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-bwignore="true"
                  data-form-type="other"
                  spellCheck={false}
                  className="w-full bg-slate-950 border border-slate-800 focus:border-sky-500 focus:ring-1 focus:ring-sky-500 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-600 outline-none transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5 flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-slate-400" />
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => {
                    if (e.target.value === '__ADD_CUSTOM__') {
                      const custom = window.prompt('Enter new category name:');
                      const added = custom ? addCustomCategory(custom) : null;
                      if (added) setCategory(added);
                      return;
                    }
                    setCategory(e.target.value);
                    if (e.target.value === '2FA / Authenticator') {
                      setShowTotpSection(true);
                    }
                  }}
                  className="w-full bg-slate-950 border border-slate-800 focus:border-sky-500 focus:ring-1 focus:ring-sky-500 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none cursor-pointer transition-all"
                >
                  {getAllCategories().map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                  {!getAllCategories().includes(category) && (
                    <option value={category}>{category}</option>
                  )}
                  <option value="__ADD_CUSTOM__">+ Add custom category...</option>
                </select>
              </div>
            </div>

            {/* Username / Email */}
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-slate-400" />
                Username / Email
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="alice@proton.me or user123"
                autoComplete="off"
                data-lpignore="true"
                data-1p-ignore="true"
                data-bwignore="true"
                data-form-type="other"
                spellCheck={false}
                className="w-full bg-slate-950 border border-slate-800 focus:border-sky-500 focus:ring-1 focus:ring-sky-500 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-600 outline-none transition-all"
              />
            </div>

            {/* Password with Generator Button */}
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Key className="w-3.5 h-3.5 text-slate-400" />
                  Password {category === '2FA / Authenticator' || totpSecret ? '(Optional)' : '*'}
                </span>
                {category === '2FA / Authenticator' && (
                  <span className="text-[10px] text-sky-400">Optional for 2FA-only items</span>
                )}
              </label>
              <div className="relative flex items-center">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required={category !== '2FA / Authenticator' && !totpSecret}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={category === '2FA / Authenticator' ? 'Optional password...' : 'Password'}
                  autoComplete="new-password"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-bwignore="true"
                  data-form-type="other"
                  spellCheck={false}
                  className="w-full bg-slate-950 border border-slate-800 focus:border-sky-500 focus:ring-1 focus:ring-sky-500 rounded-xl pl-3.5 pr-20 py-2.5 text-sm font-mono text-white placeholder-slate-600 outline-none transition-all"
                />
                <div className="absolute right-2 flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-white transition-colors"
                    title={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowGenerator(true)}
                    className="p-1.5 rounded-lg text-sky-400 hover:text-sky-300 hover:bg-sky-500/10 transition-colors"
                    title="Generate secure password"
                  >
                    <Sparkles className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* 2FA Authenticator (TOTP) Section */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/40 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowTotpSection(!showTotpSection)}
                className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-medium text-slate-300 hover:bg-slate-800/40 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-sky-400" />
                  <span className="font-semibold text-slate-200">2FA Authenticator (TOTP)</span>
                  {totpSecret && (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                      Configured
                    </span>
                  )}
                </div>
                {showTotpSection ? (
                  <ChevronUp className="w-4 h-4 text-slate-400" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400" />
                )}
              </button>

              {showTotpSection && (
                <div className="p-3.5 pt-1 space-y-3 border-t border-slate-800/80 bg-slate-950/70">
                  <div>
                    <div className="flex items-center justify-between mb-1.5 gap-2">
                      <label className="text-[11px] font-medium text-slate-400">
                        Shared Secret Key or otpauth:// URI
                      </label>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setIsQrScannerOpen(true)}
                          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/30 text-[11px] font-semibold text-sky-400 transition-all active:scale-95 cursor-pointer"
                        >
                          <Camera className="w-3 h-3" />
                          <span>Scan QR Code</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setTotpSecret('JBSWY3DPEHPK3PXP');
                            if (!title) setTitle('Demo Service');
                            if (!username) setUsername('demo@example.com');
                          }}
                          className="text-[10px] text-slate-400 hover:text-sky-300 hover:underline cursor-pointer"
                        >
                          Try Demo Key
                        </button>
                      </div>
                    </div>
                    <div className="relative">
                      <input
                        type="text"
                        value={totpSecret}
                        onChange={(e) => handleTotpInputChange(e.target.value)}
                        placeholder="e.g. JBSWY3DPEHPK3PXP or paste otpauth://..."
                        autoComplete="off"
                        spellCheck={false}
                        className="w-full bg-slate-900 border border-slate-800 focus:border-sky-500 focus:ring-1 focus:ring-sky-500 rounded-xl px-3 py-2 text-xs font-mono text-white placeholder-slate-600 outline-none transition-all"
                      />
                    </div>
                    <p className="text-[10px] text-slate-500 mt-1">
                      From your service's 2-step setup: copy the text key or paste the full <code className="text-slate-400 font-mono">otpauth://</code> link.
                    </p>
                  </div>

                  {/* Live TOTP Verification Preview */}
                  {totpSecret && (
                    <div className="pt-1">
                      <div className="text-[11px] font-medium text-slate-400 mb-1 flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                        <span>Live Verification Preview:</span>
                      </div>
                      <TotpBadge
                        secret={totpSecret}
                        digits={totpDigits}
                        period={totpPeriod}
                        algorithm={totpAlgorithm}
                        size="sm"
                      />
                    </div>
                  )}

                  {/* Optional Custom Issuer */}
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-400 mb-1">
                        Issuer (Optional)
                      </label>
                      <input
                        type="text"
                        value={totpIssuer}
                        onChange={(e) => setTotpIssuer(e.target.value)}
                        placeholder="e.g. GitHub"
                        className="w-full bg-slate-900 border border-slate-800 focus:border-sky-500 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-slate-600 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-400 mb-1">
                        Digits & Period
                      </label>
                      <div className="flex gap-2">
                        <select
                          value={totpDigits}
                          onChange={(e) => setTotpDigits(Number(e.target.value))}
                          className="w-1/2 bg-slate-900 border border-slate-800 rounded-lg px-2 py-1.5 text-xs text-white outline-none cursor-pointer"
                        >
                          <option value={6}>6 Digits</option>
                          <option value={8}>8 Digits</option>
                        </select>
                        <select
                          value={totpPeriod}
                          onChange={(e) => setTotpPeriod(Number(e.target.value))}
                          className="w-1/2 bg-slate-900 border border-slate-800 rounded-lg px-2 py-1.5 text-xs text-white outline-none cursor-pointer"
                        >
                          <option value={30}>30s</option>
                          <option value={60}>60s</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Website URL */}
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-slate-400" />
                Website URL
              </label>
              <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://example.com"
                autoComplete="off"
                data-lpignore="true"
                data-1p-ignore="true"
                data-bwignore="true"
                data-form-type="other"
                spellCheck={false}
                className="w-full bg-slate-950 border border-slate-800 focus:border-sky-500 focus:ring-1 focus:ring-sky-500 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-600 outline-none transition-all"
              />
            </div>

            {/* Secure Notes */}
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-slate-400" />
                Notes
              </label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Recovery codes, PINs, or security questions..."
                autoComplete="off"
                data-lpignore="true"
                data-1p-ignore="true"
                data-bwignore="true"
                data-form-type="other"
                spellCheck={false}
                className="w-full bg-slate-950 border border-slate-800 focus:border-sky-500 focus:ring-1 focus:ring-sky-500 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-600 outline-none transition-all resize-none"
              />
            </div>

            {/* Delete Confirmation Box */}
            {showDeleteConfirm && (
              <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-between gap-3 text-xs text-rose-300">
                <span>Permanently remove this entry from your vault?</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowDeleteConfirm(false)}
                    className="px-2.5 py-1 rounded bg-slate-800 text-slate-300 hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleDelete}
                    disabled={isDeleting}
                    className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white font-medium"
                  >
                    {isDeleting ? 'Deleting...' : 'Confirm'}
                  </button>
                </div>
              </div>
            )}

            {/* Footer Buttons */}
            <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-3">
              {item && item.id && onDelete ? (
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(true)}
                  className="flex items-center gap-1.5 text-xs text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 py-2 px-3 rounded-xl transition-all"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Delete</span>
                </button>
              ) : (
                <div />
              )}

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-white hover:bg-slate-800 transition-all"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleSubmit()}
                  disabled={isSaving}
                  className="px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-semibold text-xs shadow-lg shadow-sky-500/20 transition-all active:scale-98 cursor-pointer"
                >
                  {isSaving ? 'Saving...' : 'Save Credential'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Password Generator Sub-modal */}
      <PasswordGeneratorModal
        isOpen={showGenerator}
        onClose={() => setShowGenerator(false)}
        onApply={(generated) => {
          setPassword(generated);
          setShowPassword(true);
        }}
      />

      {/* QR Code Camera Scanner Modal */}
      <QrScannerModal
        isOpen={isQrScannerOpen}
        onClose={() => setIsQrScannerOpen(false)}
        onScan={(decoded) => {
          handleTotpInputChange(decoded);
          setShowTotpSection(true);
        }}
      />
    </>
  );
};

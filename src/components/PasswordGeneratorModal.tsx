import React, { useState, useEffect } from 'react';
import { X, RefreshCw, Copy, Check, Shield } from 'lucide-react';
import {
  generatePassword,
  evaluatePasswordStrength,
  GeneratorOptions,
  DEFAULT_GENERATOR_OPTIONS,
} from '../utils/passwordGenerator';
import { copyToClipboardSecurely } from '../utils/clipboard';

interface PasswordGeneratorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApply?: (generatedPassword: string) => void;
}

export const PasswordGeneratorModal: React.FC<PasswordGeneratorModalProps> = ({
  isOpen,
  onClose,
  onApply,
}) => {
  const [options, setOptions] = useState<GeneratorOptions>(DEFAULT_GENERATOR_OPTIONS);
  const [password, setPassword] = useState<string>('');
  const [copied, setCopied] = useState<boolean>(false);
  const [countdown, setCountdown] = useState<number>(0);

  const regenerate = () => {
    setPassword(generatePassword(options));
    setCopied(false);
  };

  useEffect(() => {
    if (isOpen) {
      regenerate();
    }
  }, [isOpen]);

  // Regenerate when options change
  const updateOption = (key: keyof GeneratorOptions, val: number | boolean) => {
    const next = { ...options, [key]: val };
    setOptions(next);
    setPassword(generatePassword(next));
  };

  const strength = evaluatePasswordStrength(password);

  const handleCopy = async () => {
    await copyToClipboardSecurely(
      password,
      (sec) => setCountdown(sec),
      () => setCountdown(0)
    );
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleApply = () => {
    onApply?.(password);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl relative overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-sky-500/10 border border-sky-500/30 flex items-center justify-center text-sky-400">
              <Shield className="w-4 h-4" />
            </div>
            <h3 className="text-base font-semibold text-slate-100">Password Generator</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Generated Password Box */}
        <div className="mt-5 p-4 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3">
          <span className="font-mono text-lg font-semibold tracking-wide text-sky-400 break-all select-all">
            {password}
          </span>
          <button
            onClick={regenerate}
            title="Regenerate"
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-all active:scale-95 flex-shrink-0"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        {/* Strength Indicator */}
        <div className="mt-3 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">Strength:</span>
            <span style={{ color: strength.color }} className="font-medium">
              {strength.label}
            </span>
          </div>
          <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full transition-all duration-300 rounded-full"
              style={{
                width: `${strength.score}%`,
                backgroundColor: strength.color,
              }}
            />
          </div>
        </div>

        {/* Options Controls */}
        <div className="mt-6 space-y-4">
          <div>
            <div className="flex justify-between text-xs text-slate-300 font-medium mb-1.5">
              <span>Length</span>
              <span className="font-mono text-sky-400">{options.length} characters</span>
            </div>
            <input
              type="range"
              min={8}
              max={64}
              value={options.length}
              onChange={(e) => updateOption('length', parseInt(e.target.value, 10))}
              className="w-full accent-sky-400 bg-slate-800 h-2 rounded-lg cursor-pointer"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-2">
            {[
              { id: 'uppercase', label: 'Uppercase (A-Z)' },
              { id: 'lowercase', label: 'Lowercase (a-z)' },
              { id: 'numbers', label: 'Numbers (0-9)' },
              { id: 'symbols', label: 'Symbols (!@#$)' },
            ].map(({ id, label }) => {
              const key = id as keyof GeneratorOptions;
              const isChecked = !!options[key];
              return (
                <label
                  key={id}
                  className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs font-medium cursor-pointer transition-all ${
                    isChecked
                      ? 'bg-sky-500/10 border-sky-500/30 text-sky-300'
                      : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={(e) => updateOption(key, e.target.checked)}
                    className="w-4 h-4 rounded text-sky-500 bg-slate-800 border-slate-700 focus:ring-0"
                  />
                  <span>{label}</span>
                </label>
              );
            })}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="mt-6 flex items-center gap-3">
          <button
            onClick={handleCopy}
            className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sm font-medium text-slate-200 transition-all active:scale-98"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-emerald-400" />
                <span className="text-emerald-400">
                  {countdown > 0 ? `Copied (${countdown}s)` : 'Copied!'}
                </span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>Copy</span>
              </>
            )}
          </button>

          {onApply && (
            <button
              onClick={handleApply}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm shadow-lg shadow-sky-500/20 transition-all active:scale-98"
            >
              Use Password
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

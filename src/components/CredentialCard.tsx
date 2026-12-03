import React, { useState } from 'react';
import { Copy, Check, Globe, User, Key, Shield } from 'lucide-react';
import { VaultItemPayload } from '../crypto/types';
import { copyToClipboardSecurely } from '../utils/clipboard';
import { TotpBadge } from './TotpBadge';

interface CredentialCardProps {
  item: VaultItemPayload;
  onClick: () => void;
}

export const CredentialCard: React.FC<CredentialCardProps> = ({ item, onClick }) => {
  const [copiedUser, setCopiedUser] = useState(false);
  const [copiedPass, setCopiedPass] = useState(false);
  const [passCountdown, setPassCountdown] = useState(0);

  const handleCopyUser = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!item.username) return;
    await copyToClipboardSecurely(item.username);
    setCopiedUser(true);
    setTimeout(() => setCopiedUser(false), 2000);
  };

  const handleCopyPassword = async (e: React.MouseEvent) => {
    e.stopPropagation();
    await copyToClipboardSecurely(
      item.password,
      (sec) => {
        setPassCountdown(sec);
        if (sec > 0) setCopiedPass(true);
      },
      () => {
        setCopiedPass(false);
        setPassCountdown(0);
      }
    );
  };

  // Get domain name for display
  const getDomain = (urlStr?: string): string | null => {
    if (!urlStr) return null;
    try {
      const u = new URL(urlStr.startsWith('http') ? urlStr : `https://${urlStr}`);
      return u.hostname.replace(/^www\./, '');
    } catch {
      return urlStr;
    }
  };

  const domain = getDomain(item.url);

  return (
    <div
      onClick={onClick}
      className="bg-slate-900/90 hover:bg-slate-900 border border-slate-800 hover:border-slate-700/80 rounded-2xl p-5 shadow-lg hover:shadow-xl transition-all duration-200 cursor-pointer group flex flex-col justify-between"
    >
      <div>
        {/* Card Header */}
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-slate-800 border border-slate-700/50 flex items-center justify-center text-sky-400 group-hover:scale-105 transition-transform flex-shrink-0">
              <Shield className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h4 className="text-sm font-semibold text-slate-100 truncate group-hover:text-sky-400 transition-colors">
                {item.title}
              </h4>
              {domain && (
                <div className="flex items-center gap-1 text-[11px] text-slate-400 truncate">
                  <Globe className="w-3 h-3 flex-shrink-0" />
                  <span className="truncate">{domain}</span>
                </div>
              )}
            </div>
          </div>

          {item.category && (
            <span className="text-[10px] uppercase tracking-wider font-semibold px-2 py-0.5 rounded-md bg-slate-800 text-slate-400 border border-slate-700/60 flex-shrink-0">
              {item.category}
            </span>
          )}
        </div>

        {/* Username Preview */}
        {item.username && (
          <div className="flex items-center gap-2 text-xs text-slate-300 py-1.5 px-2.5 rounded-lg bg-slate-950/60 border border-slate-800/80 mb-3">
            <User className="w-3.5 h-3.5 text-slate-500 flex-shrink-0" />
            <span className="truncate font-mono">{item.username}</span>
          </div>
        )}

        {/* 2FA TOTP Token Preview (if configured) */}
        {item.totpSecret && (
          <div className="mb-3" onClick={(e) => e.stopPropagation()}>
            <TotpBadge
              secret={item.totpSecret}
              digits={item.totpDigits}
              period={item.totpPeriod}
              algorithm={item.totpAlgorithm}
              size="sm"
            />
          </div>
        )}
      </div>

      {/* Card Actions Footer */}
      <div className="pt-3 border-t border-slate-800/60 flex items-center justify-between gap-2 text-xs">
        {/* Copy Username Button */}
        {item.username ? (
          <button
            type="button"
            onClick={handleCopyUser}
            className="flex items-center gap-1.5 py-1.5 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-all active:scale-95"
            title="Copy Username"
          >
            {copiedUser ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>User</span>
          </button>
        ) : (
          <div />
        )}

        {/* Secure Copy Password Button with 30s Countdown */}
        <button
          type="button"
          onClick={handleCopyPassword}
          className={`flex items-center gap-1.5 py-1.5 px-3 rounded-lg font-medium transition-all active:scale-95 ${
            copiedPass
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
              : 'bg-sky-500/10 hover:bg-sky-500/20 text-sky-400 border border-sky-500/20'
          }`}
          title="Secure Copy Password (30s auto-clear)"
        >
          {copiedPass ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400" />
              <span>{passCountdown > 0 ? `${passCountdown}s` : 'Copied'}</span>
            </>
          ) : (
            <>
              <Key className="w-3.5 h-3.5" />
              <span>Copy Pass</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};

import React, { useState, useMemo } from 'react';
import {
  Search,
  Plus,
  Clock,
  Edit2,
  Trash2,
  Camera,
} from 'lucide-react';
import { VaultItemPayload } from '../crypto/types';
import { TotpBadge } from '../components/TotpBadge';
import { QrScannerModal } from '../components/QrScannerModal';

interface AuthenticatorViewProps {
  items: VaultItemPayload[];
  onAddTotp: () => void;
  onScanTotp?: (decoded: string) => void;
  onEditItem: (item: VaultItemPayload) => void;
  onDeleteItem: (id: string) => Promise<void>;
}

export const AuthenticatorView: React.FC<AuthenticatorViewProps> = ({
  items,
  onAddTotp,
  onScanTotp,
  onEditItem,
  onDeleteItem,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [isQrScannerOpen, setIsQrScannerOpen] = useState(false);

  // Filter vault items to only those that have a configured 2FA TOTP secret
  const totpItems = useMemo(() => {
    return items.filter(
      (item) => Boolean(item.totpSecret) || item.category === '2FA / Authenticator'
    );
  }, [items]);

  const filteredTotpItems = useMemo(() => {
    if (!searchQuery.trim()) return totpItems;
    const q = searchQuery.toLowerCase();
    return totpItems.filter(
      (item) =>
        item.title?.toLowerCase().includes(q) ||
        item.username?.toLowerCase().includes(q) ||
        item.totpIssuer?.toLowerCase().includes(q) ||
        item.notes?.toLowerCase().includes(q)
    );
  }, [totpItems, searchQuery]);

  // Determine a nice icon or color badge based on the service/issuer name
  const getServiceColor = (title = '', issuer = '') => {
    const combined = `${title} ${issuer}`.toLowerCase();
    if (combined.includes('google')) return 'bg-red-500/10 border-red-500/30 text-red-400';
    if (combined.includes('github')) return 'bg-purple-500/10 border-purple-500/30 text-purple-400';
    if (combined.includes('aws') || combined.includes('amazon'))
      return 'bg-amber-500/10 border-amber-500/30 text-amber-400';
    if (combined.includes('microsoft')) return 'bg-blue-500/10 border-blue-500/30 text-blue-400';
    if (combined.includes('discord')) return 'bg-indigo-500/10 border-indigo-500/30 text-indigo-400';
    return 'bg-sky-500/10 border-sky-500/30 text-sky-400';
  };

  return (
    <div className="space-y-6">
      {/* Authenticator Hub Header Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-sky-950/40 via-slate-900 to-indigo-950/40 border border-sky-500/20 p-5 sm:p-6 shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-sky-500/10 border border-sky-500/30 flex items-center justify-center text-sky-400 shadow-lg shadow-sky-500/10 flex-shrink-0">
            <Clock className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
                2FA Authenticator Hub
              </h2>
              <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-400 border border-sky-500/30">
                RFC 6238
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Time-based one-time passwords encrypted client-side with AES-256-GCM
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-shrink-0">
          <button
            onClick={() => setIsQrScannerOpen(true)}
            className="px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-sky-400 hover:text-sky-300 font-semibold text-xs shadow-md transition-all flex items-center gap-2 active:scale-95"
            title="Scan QR code with camera or upload image"
          >
            <Camera className="w-4 h-4" />
            <span>Scan QR Code</span>
          </button>

          <button
            onClick={onAddTotp}
            className="px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs shadow-lg shadow-sky-500/20 transition-all flex items-center gap-2 active:scale-95"
          >
            <Plus className="w-4 h-4" />
            <span>Add 2FA Key</span>
          </button>
        </div>
      </div>

      {/* Search and Count Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search 2FA accounts by service, email, or issuer..."
            className="w-full bg-slate-900 border border-slate-800 focus:border-sky-500 focus:ring-1 focus:ring-sky-500 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition-all shadow-sm"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-500 hover:text-slate-300"
            >
              Clear
            </button>
          )}
        </div>

        <div className="text-xs text-slate-400 flex items-center gap-2 px-1">
          <span className="w-2 h-2 rounded-full bg-sky-400" />
          <span>
            {totpItems.length} active 2FA {totpItems.length === 1 ? 'account' : 'accounts'}
          </span>
        </div>
      </div>

      {/* Authenticator Cards Grid */}
      {filteredTotpItems.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredTotpItems.map((item) => {
            const serviceStyle = getServiceColor(item.title, item.totpIssuer);
            return (
              <div
                key={item.id}
                className="bg-slate-900/90 border border-slate-800 hover:border-slate-700/80 rounded-2xl p-5 shadow-lg flex flex-col justify-between gap-4 transition-all duration-200 group"
              >
                {/* Card Header: Service Info & Actions */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl border flex items-center justify-center font-bold text-sm flex-shrink-0 ${serviceStyle}`}
                    >
                      {item.title ? item.title.slice(0, 2).toUpperCase() : '2F'}
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-sm font-semibold text-white truncate">
                        {item.title}
                      </h4>
                      {item.username && item.username !== '2FA-ONLY' && (
                        <p className="text-xs text-slate-400 truncate font-mono">
                          {item.username}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 opacity-80 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={() => onEditItem(item)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                      title="Edit 2FA details"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={async () => {
                        if (confirm(`Remove 2FA code for "${item.title}"?`)) {
                          await onDeleteItem(item.id);
                        }
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                      title="Delete 2FA entry"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Primary Large TOTP Badge */}
                {item.totpSecret ? (
                  <TotpBadge
                    secret={item.totpSecret}
                    digits={item.totpDigits}
                    period={item.totpPeriod}
                    algorithm={item.totpAlgorithm}
                    size="lg"
                  />
                ) : (
                  <div className="text-xs text-amber-400 bg-amber-500/10 border border-amber-500/30 p-3 rounded-xl">
                    No secret key provided. Click edit to configure.
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        /* Empty State */
        <div className="border border-dashed border-slate-800 rounded-3xl p-12 text-center max-w-md mx-auto my-12 bg-slate-900/30">
          <div className="w-14 h-14 rounded-2xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400 mx-auto mb-4">
            <Clock className="w-7 h-7" />
          </div>
          <h3 className="text-base font-semibold text-slate-200">
            {searchQuery ? 'No matching 2FA accounts found' : 'No 2FA Authenticators Added Yet'}
          </h3>
          <p className="text-xs text-slate-400 mt-2 max-w-xs mx-auto leading-relaxed">
            {searchQuery
              ? 'Try refining your search keyword.'
              : 'Add your 2-step verification keys (Google, GitHub, AWS, etc.) for instant zero-knowledge TOTP codes.'}
          </p>
          {!searchQuery && (
            <div className="mt-5 flex items-center justify-center gap-3">
              <button
                onClick={() => setIsQrScannerOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-400 font-semibold text-xs shadow-md transition-all active:scale-95"
              >
                <Camera className="w-4 h-4" />
                <span>Scan QR Code</span>
              </button>
              <button
                onClick={onAddTotp}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs shadow-lg shadow-sky-500/20 transition-all active:scale-95"
              >
                <Plus className="w-4 h-4" />
                <span>Enter Key</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* QR Scanner Modal */}
      <QrScannerModal
        isOpen={isQrScannerOpen}
        onClose={() => setIsQrScannerOpen(false)}
        onScan={(decoded) => {
          if (onScanTotp) {
            onScanTotp(decoded);
          }
        }}
      />
    </div>
  );
};

import React, { useState, useEffect } from 'react';
import { Cloud, RefreshCw, CloudOff, AlertCircle, HardDrive, Database } from 'lucide-react';
import { syncManager } from '../services/sync/syncManager';
import { SyncProviderStatus } from '../services/sync/types';

interface SyncBadgeProps {
  userId?: string;
  onClick?: () => void;
}

export const SyncBadge: React.FC<SyncBadgeProps> = ({ onClick }) => {
  const [status, setStatus] = useState<SyncProviderStatus>(syncManager.getStatus());

  useEffect(() => {
    const unsub = syncManager.onStatusChange((newStatus) => {
      setStatus(newStatus);
    });
    return unsub;
  }, []);

  const getBadgeConfig = () => {
    if (status.status === 'error') {
      return {
        icon: <AlertCircle className="w-3.5 h-3.5 text-rose-400" />,
        label: 'Sync Error',
        classes: 'bg-rose-500/10 text-rose-400 border-rose-500/30 hover:border-rose-500/50',
      };
    }

    if (status.status === 'syncing') {
      return {
        icon: <RefreshCw className="w-3.5 h-3.5 text-amber-400 animate-spin" />,
        label: 'Syncing...',
        classes: 'bg-amber-500/10 text-amber-400 border-amber-500/30',
      };
    }

    if (status.provider === 'google-drive') {
      return {
        icon: <HardDrive className="w-3.5 h-3.5 text-emerald-400" />,
        label: 'Google Drive',
        classes: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30 hover:border-emerald-500/50',
      };
    }

    if (status.provider === 'onedrive') {
      return {
        icon: <Cloud className="w-3.5 h-3.5 text-blue-400" />,
        label: 'OneDrive',
        classes: 'bg-blue-500/10 text-blue-300 border-blue-500/30 hover:border-blue-500/50',
      };
    }

    if (status.provider === 'firebase') {
      return {
        icon: <Database className="w-3.5 h-3.5 text-sky-400" />,
        label: status.status === 'synced' ? 'Firebase Cloud' : 'Cloud Setup',
        classes: 'bg-sky-500/10 text-sky-300 border-sky-500/30 hover:border-sky-500/50',
      };
    }

    return {
      icon: <CloudOff className="w-3.5 h-3.5 text-slate-400" />,
      label: 'Local Offline',
      classes: 'bg-slate-900 text-slate-400 border-slate-800 hover:border-slate-700 hover:text-white',
    };
  };

  const config = getBadgeConfig();

  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-all active:scale-95 cursor-pointer shadow-sm ${config.classes}`}
      title="Click to configure cloud sync providers"
    >
      {config.icon}
      <span>{config.label}</span>
    </button>
  );
};

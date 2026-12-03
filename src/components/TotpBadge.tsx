import React, { useState, useEffect, useCallback } from 'react';
import { Copy, Check, Clock, AlertCircle } from 'lucide-react';
import { generateTotp, getTotpTimeRemaining, formatTotpCode } from '../crypto/totp';
import { copyToClipboardSecurely } from '../utils/clipboard';
import { TotpAlgorithm } from '../crypto/types';

interface TotpBadgeProps {
  secret: string;
  digits?: number;
  period?: number;
  algorithm?: TotpAlgorithm;
  size?: 'sm' | 'md' | 'lg';
  compact?: boolean;
}

export const TotpBadge: React.FC<TotpBadgeProps> = ({
  secret,
  digits = 6,
  period = 30,
  algorithm = 'SHA-1',
  size = 'md',
  compact = false,
}) => {
  const [code, setCode] = useState<string>('------');
  const [remaining, setRemaining] = useState<number>(30);
  const [percent, setPercent] = useState<number>(100);
  const [copied, setCopied] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Compute the current token
  const updateCode = useCallback(async () => {
    try {
      const token = await generateTotp(secret, {
        digits,
        period,
        algorithm,
      });
      setCode(token);
      setError(null);
    } catch (err: unknown) {
      setError('Invalid key');
      setCode('------');
    }
  }, [secret, digits, period, algorithm]);

  useEffect(() => {
    // Immediate calculation
    updateCode();
    const { remainingSeconds, percentRemaining } = getTotpTimeRemaining(period);
    setRemaining(remainingSeconds);
    setPercent(percentRemaining);

    // High precision ticker (every 500ms for smooth SVG ring)
    let lastPeriodStep = Math.floor(Date.now() / 1000 / period);
    const interval = setInterval(() => {
      const currentPeriodStep = Math.floor(Date.now() / 1000 / period);
      if (currentPeriodStep !== lastPeriodStep) {
        lastPeriodStep = currentPeriodStep;
        updateCode();
      }

      const status = getTotpTimeRemaining(period);
      setRemaining(status.remainingSeconds);
      setPercent(status.percentRemaining);
    }, 500);

    return () => clearInterval(interval);
  }, [updateCode, period]);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (code === '------' || error) return;
    await copyToClipboardSecurely(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Determine urgency color scheme
  const getUrgencyClasses = () => {
    if (remaining <= 5) {
      return {
        text: 'text-rose-400',
        stroke: 'stroke-rose-500',
        bg: 'bg-rose-500/10 border-rose-500/30',
      };
    }
    if (remaining <= 10) {
      return {
        text: 'text-amber-400',
        stroke: 'stroke-amber-500',
        bg: 'bg-amber-500/10 border-amber-500/30',
      };
    }
    return {
      text: 'text-sky-400',
      stroke: 'stroke-sky-400',
      bg: 'bg-sky-500/10 border-sky-500/20',
    };
  };

  const urgency = getUrgencyClasses();

  if (error) {
    return (
      <div className="flex items-center gap-1.5 text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 px-2.5 py-1.5 rounded-lg">
        <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
        <span>{error}</span>
      </div>
    );
  }

  // Circular timer parameters
  const strokeWidth = size === 'lg' ? 3 : 2.5;
  const radius = size === 'lg' ? 14 : size === 'sm' ? 8 : 10;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (percent / 100) * circumference;

  if (compact) {
    return (
      <div
        onClick={handleCopy}
        className={`group inline-flex items-center gap-2 px-2.5 py-1 rounded-lg border transition-all cursor-pointer ${urgency.bg} hover:border-sky-400`}
        title={`Click to copy 2FA Code (${remaining}s remaining)`}
      >
        <span className={`font-mono font-bold tracking-widest text-xs ${urgency.text}`}>
          {formatTotpCode(code)}
        </span>
        <div className="relative w-4 h-4 flex items-center justify-center">
          <svg className="w-4 h-4 -rotate-90 transform" viewBox="0 0 24 24">
            <circle
              cx="12"
              cy="12"
              r="8"
              className="stroke-slate-800"
              strokeWidth="2.5"
              fill="transparent"
            />
            <circle
              cx="12"
              cy="12"
              r="8"
              className={`${urgency.stroke} transition-all duration-300`}
              strokeWidth="2.5"
              strokeDasharray={2 * Math.PI * 8}
              strokeDashoffset={2 * Math.PI * 8 - (percent / 100) * (2 * Math.PI * 8)}
              strokeLinecap="round"
              fill="transparent"
            />
          </svg>
        </div>
        {copied ? (
          <Check className="w-3.5 h-3.5 text-emerald-400" />
        ) : (
          <Copy className="w-3 h-3 text-slate-400 group-hover:text-white" />
        )}
      </div>
    );
  }

  return (
    <div
      onClick={handleCopy}
      className={`group flex items-center justify-between gap-3 p-2.5 sm:p-3 rounded-xl border bg-slate-950/80 transition-all cursor-pointer hover:border-sky-500/50 shadow-sm ${urgency.bg}`}
      title={`Click to copy 2FA token (${remaining}s remaining)`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        {/* Countdown Ring */}
        <div className="relative flex items-center justify-center flex-shrink-0">
          <svg
            className={`-rotate-90 transform ${size === 'lg' ? 'w-9 h-9' : 'w-7 h-7'}`}
            viewBox={size === 'lg' ? '0 0 36 36' : '0 0 28 28'}
          >
            <circle
              cx={size === 'lg' ? 18 : 14}
              cy={size === 'lg' ? 18 : 14}
              r={radius}
              className="stroke-slate-800"
              strokeWidth={strokeWidth}
              fill="transparent"
            />
            <circle
              cx={size === 'lg' ? 18 : 14}
              cy={size === 'lg' ? 18 : 14}
              r={radius}
              className={`${urgency.stroke} transition-all duration-300`}
              strokeWidth={strokeWidth}
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
              fill="transparent"
            />
          </svg>
          <span
            className={`absolute font-mono text-[9px] font-bold ${
              size === 'lg' ? 'text-[11px]' : 'text-[9px]'
            } ${urgency.text}`}
          >
            {remaining}
          </span>
        </div>

        {/* Formatted Code */}
        <div className="flex flex-col">
          <span className="text-[10px] uppercase font-semibold text-slate-400 tracking-wider flex items-center gap-1">
            <Clock className="w-3 h-3" />
            2FA Code
          </span>
          <span
            className={`font-mono font-bold tracking-widest ${
              size === 'lg' ? 'text-2xl sm:text-3xl' : 'text-base sm:text-lg'
            } ${urgency.text}`}
          >
            {formatTotpCode(code)}
          </span>
        </div>
      </div>

      {/* Copy Action Button */}
      <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800/80 group-hover:bg-slate-700/80 text-slate-300 group-hover:text-white text-xs font-medium transition-all flex-shrink-0">
        {copied ? (
          <>
            <Check className="w-3.5 h-3.5 text-emerald-400" />
            <span className="text-emerald-400 font-semibold">Copied</span>
          </>
        ) : (
          <>
            <Copy className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Copy</span>
          </>
        )}
      </div>
    </div>
  );
};

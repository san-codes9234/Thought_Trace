import React, { useEffect, useState } from 'react';
import { Clock, AlertTriangle } from 'lucide-react';
import type { AssessmentStatus } from '../../types/assessment';

interface AssessmentCountdownTimerProps {
  expiresAt: string;
  totalDurationMinutes: number;
  status: AssessmentStatus;
  onExpire?: () => void;
  className?: string;
}

export const AssessmentCountdownTimer: React.FC<AssessmentCountdownTimerProps> = ({
  expiresAt,
  totalDurationMinutes,
  status,
  onExpire,
  className = '',
}) => {
  const [secondsRemaining, setSecondsRemaining] = useState<number>(() => {
    const diffMs = new Date(expiresAt).getTime() - Date.now();
    return Math.max(0, Math.floor(diffMs / 1000));
  });

  useEffect(() => {
    if (status !== 'in_progress') return;

    const interval = setInterval(() => {
      const diffMs = new Date(expiresAt).getTime() - Date.now();
      const remaining = Math.max(0, Math.floor(diffMs / 1000));
      setSecondsRemaining(remaining);

      if (remaining === 0) {
        clearInterval(interval);
        if (onExpire) {
          onExpire();
        }
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [expiresAt, status, onExpire]);

  // Format as HH:MM:SS or MM:SS
  const formatTime = (totalSec: number) => {
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;

    if (hrs > 0) {
      return `${hrs.toString().padStart(2, '0')}:${mins
        .toString()
        .padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const totalSeconds = totalDurationMinutes * 60;
  const percentRemaining =
    totalSeconds > 0 ? Math.min(100, Math.max(0, (secondsRemaining / totalSeconds) * 100)) : 0;

  const isExpired = secondsRemaining === 0 || status === 'expired';
  const isCritical = secondsRemaining > 0 && secondsRemaining <= 300; // < 5 mins
  const isWarning = secondsRemaining > 300 && secondsRemaining <= 600; // < 10 mins

  // Styling based on urgency
  let containerBg = 'bg-[#161a1d] border-white/10 text-[#f0ece2]';
  let badgeColor = 'text-[#c0a77e] bg-[#c0a77e]/10 border-[#c0a77e]/20';
  let barColor = 'bg-[#c0a77e]';

  if (isExpired) {
    containerBg = 'bg-rose-950/30 border-rose-500/30 text-rose-200';
    badgeColor = 'text-rose-400 bg-rose-500/20 border-rose-500/30';
    barColor = 'bg-rose-500';
  } else if (isCritical) {
    containerBg = 'bg-rose-950/20 border-rose-500/40 text-rose-100 animate-pulse';
    badgeColor = 'text-rose-400 bg-rose-500/20 border-rose-500/40';
    barColor = 'bg-rose-500';
  } else if (isWarning) {
    containerBg = 'bg-amber-950/20 border-amber-500/30 text-amber-100';
    badgeColor = 'text-amber-400 bg-amber-500/20 border-amber-500/30';
    barColor = 'bg-amber-400';
  }

  return (
    <div
      role="timer"
      aria-label="Assessment Countdown Timer"
      aria-live="polite"
      data-testid="assessment-countdown-timer"
      className={`flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-2.5 rounded-xl border ${containerBg} ${className}`}
    >
      <div className="flex items-center gap-2.5">
        {isExpired ? (
          <AlertTriangle size={18} className="text-rose-400 shrink-0" />
        ) : isCritical ? (
          <AlertTriangle size={18} className="text-rose-400 shrink-0" />
        ) : isWarning ? (
          <Clock size={18} className="text-amber-400 shrink-0" />
        ) : (
          <Clock size={18} className="text-[#c0a77e] shrink-0" />
        )}

        <div>
          <span className="text-[10px] font-mono tracking-wider uppercase text-[#9b9e9b] block">
            {isExpired ? 'Session Expired' : 'Time Remaining'}
          </span>
          <div className="flex items-center gap-2">
            <span
              data-testid="timer-display"
              className="text-lg md:text-xl font-mono font-bold tracking-wider"
            >
              {isExpired ? '00:00' : formatTime(secondsRemaining)}
            </span>
            {isCritical && !isExpired && (
              <span className="text-[10px] font-semibold text-rose-400 uppercase tracking-wide">
                Final 5 Minutes
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="w-full sm:w-36 flex flex-col gap-1 items-end">
        <div className="flex items-center justify-between w-full text-[10px] text-[#9b9e9b]">
          <span>Limit: {totalDurationMinutes}m</span>
          <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono border ${badgeColor}`}>
            {status}
          </span>
        </div>
        <div className="w-full h-1.5 bg-black/40 rounded-full overflow-hidden border border-white/5">
          <div
            className={`h-full transition-all duration-1000 ${barColor}`}
            style={{ width: `${percentRemaining}%` }}
          />
        </div>
      </div>
    </div>
  );
};

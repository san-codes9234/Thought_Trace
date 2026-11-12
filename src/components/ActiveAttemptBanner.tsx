import React, { useState, useEffect } from 'react';
import {
  Clock,
  ExternalLink,
  XCircle,
  AlertTriangle,
  Flame,
} from 'lucide-react';
import type { Attempt } from '../types/attempt';
import type { Problem } from '../types/problem';
import { formatElapsedSeconds } from '../utils/time';
import { VenomButton } from './VenomButton';

interface ActiveAttemptBannerProps {
  attempt: Attempt;
  problem: Problem | null;
  onComplete: () => void;
  onAbandon: () => void;
  isUpdating?: boolean;
}

export const ActiveAttemptBanner: React.FC<ActiveAttemptBannerProps> = ({
  attempt,
  problem,
  onComplete,
  onAbandon,
  isUpdating = false,
}) => {
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(() => {
    const startMs = new Date(attempt.startedAt).getTime();
    if (isNaN(startMs)) return 0;
    return Math.max(0, Math.floor((Date.now() - startMs) / 1000));
  });

  useEffect(() => {
    const startMs = new Date(attempt.startedAt).getTime();
    if (isNaN(startMs)) return;

    const updateTimer = () => {
      const nowMs = Date.now();
      setElapsedSeconds(Math.max(0, Math.floor((nowMs - startMs) / 1000)));
    };

    updateTimer();
    const intervalId = setInterval(updateTimer, 1000);
    return () => clearInterval(intervalId);
  }, [attempt.startedAt]);

  const problemTitle = problem?.title || `Problem ${attempt.problemId}`;
  const externalUrl = problem?.externalUrl;

  return (
    <aside
      aria-label="Active practice attempt session"
      data-testid="active-attempt-banner"
      className="w-full p-4 md:p-5 rounded-2xl border border-[#c0a77e]/50 bg-gradient-to-r from-[#2c1c14]/70 via-[#141719] to-[#2c1c14]/70 shadow-amber-lg animate-fade-in"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Session info & Problem header */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono uppercase tracking-wider bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Active Attempt
            </span>
            <span className="text-[11px] font-mono text-[#9b9e9b]">
              ID: {attempt.id}
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-lg font-semibold text-[#f0ece2]">
              {problemTitle}
            </h3>

            {externalUrl && (
              <a
                href={externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs text-[#c0a77e] hover:text-[#d4bc94] underline underline-offset-4"
                title="Solve on external platform in new tab"
              >
                <span>Solve on Platform</span>
                <ExternalLink size={12} />
              </a>
            )}

            {problem && !problem.isUrlVerified && (
              <span
                className="inline-flex items-center gap-1 text-[10px] text-amber-400/90 font-mono"
                title="External URL unverified"
              >
                <AlertTriangle size={11} />
                Unverified URL
              </span>
            )}
          </div>

          <p className="text-xs text-[#9b9e9b] flex items-center gap-1">
            <Flame size={12} className="text-[#c0a77e]" />
            <span>
              Work on the external platform, then return here to record your outcome and cognitive reflection.
            </span>
          </p>
        </div>

        {/* Live Elapsed Timer & Action Controls */}
        <div className="flex items-center gap-3 self-end md:self-center shrink-0">
          <div
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#0a0c0d] border border-white/10"
            title={`Session started: ${attempt.startedAt}. Wall-clock elapsed time.`}
          >
            <Clock size={15} className="text-[#c0a77e] animate-pulse" />
            <div className="text-right">
              <div
                data-testid="elapsed-timer-display"
                className="text-base font-mono font-semibold text-[#f0ece2]"
              >
                {formatElapsedSeconds(elapsedSeconds)}
              </div>
              <div className="text-[9px] font-mono text-[#6d726e] uppercase">
                Elapsed Wall-Clock
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <VenomButton
              type="button"
              onClick={onComplete}
              disabled={isUpdating}
              data-testid="finish-attempt-button"
              label="Finish & Reflect"
              size={40}
              stageHeight={56}
              stageWidth={170}
            />

            <button
              type="button"
              onClick={onAbandon}
              disabled={isUpdating}
              data-testid="abandon-attempt-button"
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-medium bg-[#141719] text-[#9b9e9b] hover:text-rose-400 hover:bg-rose-500/10 border border-white/10 hover:border-rose-500/30 transition-all cursor-pointer disabled:opacity-50 shadow-sm active:translate-y-0.5"
              title="Abandon this session (not counted as incorrect)"
            >
              <XCircle size={14} />
              Abandon
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
};

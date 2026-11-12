import React, { useState, useEffect, useCallback } from 'react';
import {
  History,
  Clock,
  RefreshCw,
  AlertTriangle,
  FolderOpen,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  FileText,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { Attempt, AttemptStatus, SubmissionOutcome } from '../types/attempt';
import { apiClient, ApiError } from '../lib/apiClient';
import { SEED_PROBLEMS } from '../data/problems';
import { formatElapsedSeconds } from '../utils/time';

interface AttemptHistoryProps {
  refreshTrigger?: number;
  onSelectAttempt?: (attempt: Attempt) => void;
}

function getStatusBadge(status: AttemptStatus) {
  switch (status) {
    case 'completed':
      return {
        label: 'Completed',
        className: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
      };
    case 'in_progress':
      return {
        label: 'In Progress',
        className: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
      };
    case 'abandoned':
      return {
        label: 'Abandoned',
        className: 'bg-zinc-500/10 text-zinc-400 border-zinc-500/20',
      };
    case 'interrupted':
      return {
        label: 'Interrupted',
        className: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
      };
    default:
      return {
        label: status,
        className: 'bg-white/5 text-[#9b9e9b] border-white/10',
      };
  }
}

function getOutcomeBadge(outcome: SubmissionOutcome) {
  switch (outcome) {
    case 'accepted':
      return {
        label: 'Accepted',
        className: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
      };
    case 'wrong_answer':
      return {
        label: 'Wrong Answer',
        className: 'text-rose-400 bg-rose-500/10 border-rose-500/20',
      };
    case 'time_limit_exceeded':
      return {
        label: 'Time Limit',
        className: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
      };
    case 'memory_limit_exceeded':
      return {
        label: 'Memory Limit',
        className: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
      };
    case 'runtime_error':
      return {
        label: 'Runtime Error',
        className: 'text-rose-400 bg-rose-500/10 border-rose-500/20',
      };
    case 'unknown':
      return {
        label: 'Unknown',
        className: 'text-[#9b9e9b] bg-white/5 border-white/10',
      };
    case 'unverified':
      return {
        label: 'Unverified',
        className: 'text-[#6d726e] bg-white/5 border-white/5',
      };
    default:
      return {
        label: outcome,
        className: 'text-[#9b9e9b] bg-white/5 border-white/10',
      };
  }
}

export const AttemptHistory: React.FC<AttemptHistoryProps> = ({
  refreshTrigger = 0,
}) => {
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [limit] = useState<number>(10);
  const [offset, setOffset] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedNotes, setExpandedNotes] = useState<Record<string, boolean>>({});

  const toggleNotes = (id: string) => {
    setExpandedNotes((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const fetchAttempts = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await apiClient.listAttempts({
        limit,
        offset,
      });
      setAttempts(response.items);
      setTotal(response.total);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.detail || err.title || 'Failed to retrieve attempt history.');
      } else {
        setError('Network communication failure while loading attempt history.');
      }
    } finally {
      setIsLoading(false);
    }
  }, [limit, offset]);

  useEffect(() => {
    fetchAttempts();
  }, [fetchAttempts, refreshTrigger]);

  const problemMap = new Map(SEED_PROBLEMS.map((p) => [p.id, p]));

  const currentPage = Math.floor(offset / limit) + 1;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const hasPrev = offset > 0;
  const hasNext = offset + limit < total;

  return (
    <section
      aria-labelledby="attempt-history-heading"
      data-testid="attempt-history-section"
      className="w-full space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/10">
        <div className="flex items-center gap-2">
          <History size={18} className="text-[#c0a77e]" />
          <h2
            id="attempt-history-heading"
            className="text-lg font-semibold text-[#f0ece2]"
          >
            Attempt History & Feedback
          </h2>
          {!isLoading && !error && (
            <span className="text-xs font-mono text-[#9b9e9b] bg-white/5 px-2 py-0.5 rounded border border-white/5">
              {total} {total === 1 ? 'record' : 'records'}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={fetchAttempts}
          disabled={isLoading}
          aria-label="Refresh attempt history"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/5 hover:bg-white/10 text-[#f0ece2] border border-white/10 transition-colors cursor-pointer self-start sm:self-auto disabled:opacity-50"
        >
          <RefreshCw size={12} className={isLoading ? 'animate-spin' : ''} />
          Refresh History
        </button>
      </div>

      {isLoading && (
        <div
          data-testid="history-loading"
          className="py-12 text-center space-y-2 p-6 rounded-xl border border-white/5 bg-[#121517]"
        >
          <RefreshCw size={22} className="animate-spin text-[#c0a77e] mx-auto" />
          <p className="text-xs text-[#9b9e9b]">Loading student attempt history...</p>
        </div>
      )}

      {error && !isLoading && (
        <div
          data-testid="history-error"
          role="alert"
          className="p-6 rounded-xl border border-rose-500/20 bg-rose-500/5 text-center space-y-3"
        >
          <AlertTriangle size={22} className="text-rose-400 mx-auto" />
          <p className="text-xs text-[#9b9e9b]">{error}</p>
          <button
            type="button"
            onClick={fetchAttempts}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#c0a77e] text-[#0a0c0d] hover:bg-[#d4bc94] cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {!isLoading && !error && attempts.length === 0 && (
        <div
          data-testid="history-empty"
          className="py-12 px-6 rounded-xl border border-white/5 bg-[#121517] shadow-amber-sm text-center space-y-2"
        >
          <FolderOpen size={22} className="text-[#6d726e] mx-auto" />
          <h3 className="text-sm font-medium text-[#f0ece2]">No Attempts Recorded Yet</h3>
          <p className="text-xs text-[#9b9e9b] max-w-sm mx-auto leading-relaxed">
            Select any problem from the catalog above and click "Start Attempt" to begin practice and log your problem-solving evidence.
          </p>
        </div>
      )}

      {!isLoading && !error && attempts.length > 0 && (
        <div className="space-y-2.5">
          {attempts.map((att) => {
            const prob = problemMap.get(att.problemId);
            const statusInfo = getStatusBadge(att.status);
            const outcomeInfo = getOutcomeBadge(att.outcome);

            return (
              <article
                key={att.id}
                data-testid={`attempt-row-${att.id}`}
                className="p-4 rounded-xl border border-white/10 bg-[#121517] shadow-md hover:border-[#c0a77e]/40 hover:-translate-y-0.5 transition-all text-xs space-y-3"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  {/* Problem & Outcome info */}
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-[#f0ece2] text-sm">
                        {prob?.title || att.problemId}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase tracking-wider border ${statusInfo.className}`}
                      >
                        {statusInfo.label}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase tracking-wider border ${outcomeInfo.className}`}
                      >
                        {outcomeInfo.label}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 text-[11px] text-[#9b9e9b] font-mono flex-wrap">
                      <span className="text-[#6d726e]">ID: {att.id}</span>
                      <span>Started: {new Date(att.startedAt).toLocaleDateString()}</span>
                      {att.completedAt && (
                        <span>Completed: {new Date(att.completedAt).toLocaleTimeString()}</span>
                      )}
                    </div>
                  </div>

                  {/* Evidence & Metrics */}
                  <div className="flex items-center gap-3 md:text-right flex-wrap shrink-0">
                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-white/5 border border-white/5 text-[11px] font-mono text-[#f0ece2]">
                      <Clock size={12} className="text-[#c0a77e]" />
                      <span>{formatElapsedSeconds(att.elapsedTimeSeconds)}</span>
                    </div>

                    {att.activeTimeSeconds !== null && att.activeTimeSeconds !== undefined && (
                      <div
                        data-testid={`attempt-active-time-${att.id}`}
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-white/5 border border-white/5 text-[11px] font-mono text-[#f0ece2]"
                        title="Reported active solving time"
                      >
                        <Clock size={12} className="text-emerald-400" />
                        <span>Active: {formatElapsedSeconds(att.activeTimeSeconds)}</span>
                      </div>
                    )}

                    {att.failedSubmissions !== null ? (
                      <span className="text-[11px] font-mono text-[#9b9e9b] bg-white/5 px-2 py-0.5 rounded border border-white/5">
                        {att.failedSubmissions === 0
                          ? 'Passed 1st Try'
                          : `${att.failedSubmissions} Rejected`}
                      </span>
                    ) : (
                      <span className="text-[11px] font-mono text-[#6d726e] bg-white/5 px-2 py-0.5 rounded border border-white/5">
                        Subs: Unreported
                      </span>
                    )}

                    {att.confidenceRating !== null && (
                      <span className="text-[11px] font-mono text-[#c0a77e] bg-[#c0a77e]/10 px-2 py-0.5 rounded border border-[#c0a77e]/20">
                        Conf: {att.confidenceRating}/5
                      </span>
                    )}

                    {att.perceivedDifficultyRating !== null && att.perceivedDifficultyRating !== undefined && (
                      <span
                        data-testid={`attempt-difficulty-rating-${att.id}`}
                        className="text-[11px] font-mono text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20"
                      >
                        Diff: {att.perceivedDifficultyRating}/5
                      </span>
                    )}

                    {att.aiAssistanceLevel !== 'none' && (
                      <span
                        className="inline-flex items-center gap-1 text-[11px] font-mono text-[#f0ece2] bg-white/5 px-2 py-0.5 rounded border border-white/5"
                        title={att.aiAssistanceNotes || att.aiAssistanceLevel}
                      >
                        <Sparkles size={11} className="text-[#c0a77e]" />
                        AI: {att.aiAssistanceLevel.replace(/_/g, ' ')}
                      </span>
                    )}
                  </div>
                </div>

                {/* Student Reflection Notes */}
                {att.studentNotes && att.studentNotes.trim() && (() => {
                  const noteText = att.studentNotes.trim();
                  const isLong = noteText.length > 120;
                  const isExpanded = !!expandedNotes[att.id];
                  const displayText = !isLong || isExpanded ? noteText : `${noteText.slice(0, 120)}...`;

                  return (
                    <div
                      data-testid={`attempt-notes-section-${att.id}`}
                      className="pt-2.5 border-t border-white/5 text-left text-xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-mono uppercase tracking-wider text-[#c0a77e] flex items-center gap-1.5">
                          <FileText size={11} />
                          Student Notes
                        </span>
                        {isLong && (
                          <button
                            type="button"
                            onClick={() => toggleNotes(att.id)}
                            data-testid={`attempt-notes-toggle-${att.id}`}
                            aria-expanded={isExpanded}
                            aria-label={isExpanded ? 'Collapse student notes' : 'Expand student notes'}
                            className="text-[10px] font-mono text-[#c0a77e] hover:text-[#d4bc94] inline-flex items-center gap-1 cursor-pointer"
                          >
                            {isExpanded ? (
                              <>
                                Show less <ChevronUp size={11} />
                              </>
                            ) : (
                              <>
                                Show more <ChevronDown size={11} />
                              </>
                            )}
                          </button>
                        )}
                      </div>
                      <p
                        data-testid={`attempt-notes-content-${att.id}`}
                        className="text-[11px] text-[#9b9e9b] leading-relaxed whitespace-pre-wrap font-sans bg-black/20 p-2.5 rounded-lg border border-white/5"
                      >
                        {displayText}
                      </p>
                    </div>
                  );
                })()}
              </article>
            );
          })}
        </div>
      )}

      {/* Pagination Controls */}
      {!isLoading && !error && total > limit && (
        <div className="flex items-center justify-between pt-3 border-t border-white/5 text-xs font-mono text-[#9b9e9b]">
          <span>
            Page {currentPage} of {totalPages} ({total} attempts)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setOffset((prev) => Math.max(0, prev - limit))}
              disabled={!hasPrev}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white/5 border border-white/10 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft size={13} /> Prev
            </button>
            <button
              type="button"
              onClick={() => setOffset((prev) => prev + limit)}
              disabled={!hasNext}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white/5 border border-white/10 disabled:opacity-40 cursor-pointer"
            >
              Next <ChevronRight size={13} />
            </button>
          </div>
        </div>
      )}
    </section>
  );
};

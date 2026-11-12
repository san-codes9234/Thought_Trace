import React, { useState, useEffect, useCallback } from 'react';
import {
  BrainCircuit,
  RefreshCw,
  AlertCircle,
  HelpCircle,
  CheckCircle2,
  Clock,
  Layers,
} from 'lucide-react';
import type { KnowledgeStateListResponse } from '../types/knowledge';
import { apiClient, ApiError } from '../lib/apiClient';
import { SEED_SKILL_MAP } from '../data/skills';

export interface KnowledgeOverviewProps {
  /** Optional refresh trigger incremented when attempts are completed or updated */
  refreshTrigger?: number;
}

export function KnowledgeOverview({ refreshTrigger }: KnowledgeOverviewProps) {
  const [data, setData] = useState<KnowledgeStateListResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchKnowledgeStates = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await apiClient.getMyKnowledgeStates();
      setData(response);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.detail || err.title || 'Failed to load knowledge state diagnostics.');
      } else {
        setError('Network error while retrieving knowledge state diagnostics.');
      }
      setData(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchKnowledgeStates();
  }, [fetchKnowledgeStates, refreshTrigger]);

  const modelVersion = data?.states && data.states.length > 0 ? data.states[0].modelVersion : null;

  return (
    <section
      aria-labelledby="knowledge-overview-heading"
      className="space-y-6 pt-4 border-t border-white/10"
      data-testid="knowledge-overview-section"
    >
      {/* Section Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="eyebrow">
            Cognitive Diagnostics <span className="eyebrow-line" />
          </p>
          <div className="flex items-center gap-3 flex-wrap">
            <h2
              id="knowledge-overview-heading"
              className="text-2xl md:text-3xl font-serif italic text-[#f0ece2]"
            >
              Skill Knowledge State
            </h2>
            {modelVersion && (
              <span
                data-testid="knowledge-model-version"
                className="px-2.5 py-0.5 rounded-full text-[11px] font-mono border border-[#c0a77e]/30 bg-[#c0a77e]/10 text-[#c0a77e]"
              >
                Model: {modelVersion}
              </span>
            )}
          </div>
          <p className="text-xs text-[#9b9e9b] max-w-2xl mt-1 leading-relaxed">
            Estimates are computed on-demand using Bayesian Knowledge Tracing (BKT) from completed attempt
            outcomes. These values reflect developmental model estimates, not certified predictions of interview readiness or hiring outcomes.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchKnowledgeStates}
          disabled={isLoading}
          data-testid="knowledge-refresh-btn"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono rounded-lg border border-white/10 bg-white/5 text-[#f0ece2] hover:bg-white/10 transition-colors disabled:opacity-50 cursor-pointer shrink-0 self-start md:self-auto"
          aria-label="Refresh knowledge state diagnostics"
        >
          <RefreshCw size={13} className={isLoading ? 'animate-spin text-[#c0a77e]' : 'text-[#c0a77e]'} />
          <span>Refresh Diagnostics</span>
        </button>
      </div>

      {/* Educational Model Notice Callout */}
      <div className="p-3.5 rounded-xl border border-white/5 bg-[#121517]/50 text-xs text-[#9b9e9b] flex items-start gap-2.5">
        <HelpCircle size={15} className="text-[#c0a77e] shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p>
            <strong className="text-[#f0ece2] font-medium">How to interpret these estimates:</strong>{' '}
            Skills marked <span className="font-mono text-zinc-400">Not assessed yet</span> have not been observed in completed attempts.
            Their baseline reflects model priors, not evidence of weakness. Only completed attempts with evaluated outcomes contribute to updates; in-progress or abandoned attempts are excluded.
          </p>
        </div>
      </div>

      {/* Loading Skeleton State */}
      {isLoading && (
        <div
          data-testid="knowledge-loading"
          aria-busy="true"
          aria-label="Loading knowledge states"
          className="grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="p-4 rounded-xl border border-white/5 bg-[#121517] animate-pulse space-y-3"
            >
              <div className="h-4 bg-white/10 rounded w-1/2" />
              <div className="h-2 bg-white/10 rounded w-full" />
              <div className="h-3 bg-white/5 rounded w-1/3" />
            </div>
          ))}
        </div>
      )}

      {/* Error & Retry State */}
      {!isLoading && error && (
        <div
          role="alert"
          data-testid="knowledge-error"
          className="p-5 rounded-xl border border-red-500/20 bg-red-500/10 text-xs text-red-300 flex flex-col md:flex-row md:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <AlertCircle size={18} className="text-red-400 shrink-0 mt-0.5" />
            <div>
              <strong className="font-semibold text-sm text-red-200 block mb-0.5">
                Unable to load knowledge diagnostics
              </strong>
              <p className="text-red-300/90 leading-relaxed">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={fetchKnowledgeStates}
            data-testid="knowledge-retry-btn"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-200 border border-red-500/30 transition-colors shrink-0 cursor-pointer self-start md:self-auto"
          >
            <RefreshCw size={13} />
            <span>Retry Diagnostics</span>
          </button>
        </div>
      )}

      {/* Empty States Fallback (Defensive) */}
      {!isLoading && !error && data && data.states.length === 0 && (
        <div
          data-testid="knowledge-empty"
          className="py-12 px-6 rounded-xl border border-white/5 bg-[#121517] text-center space-y-2"
        >
          <Layers size={22} className="text-[#6d726e] mx-auto" />
          <h3 className="text-sm font-medium text-[#f0ece2]">No Skill States Available</h3>
          <p className="text-xs text-[#9b9e9b] max-w-sm mx-auto leading-relaxed">
            No supported algorithmic skills could be retrieved from the catalog.
          </p>
        </div>
      )}

      {/* Main Knowledge States Grid */}
      {!isLoading && !error && data && data.states.length > 0 && (
        <div
          data-testid="knowledge-grid"
          className="grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          {data.states.map((state) => {
            const skillMetadata = SEED_SKILL_MAP.get(state.skillId);
            const skillName = skillMetadata?.name || state.skillId.replace(/^skill_/, '').replace(/_/g, ' ');
            const hasObservations = state.evidenceCount > 0;
            const percentageValue = (state.masteryProbability * 100).toFixed(1);

            return (
              <article
                key={state.skillId}
                data-testid={`knowledge-card-${state.skillId}`}
                className="p-4 rounded-xl border border-white/10 bg-[#121517] shadow-md hover:border-[#c0a77e]/50 hover:-translate-y-0.5 transition-all space-y-3"
              >
                {/* Header: Skill Name & Evidence Badge */}
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-0.5">
                    <h3 className="text-sm font-semibold text-[#f0ece2] leading-tight">
                      {skillName}
                    </h3>
                    {skillMetadata?.category && (
                      <span className="text-[10px] font-mono uppercase tracking-wider text-[#9b9e9b]">
                        {skillMetadata.category.replace(/_/g, ' ')}
                      </span>
                    )}
                  </div>

                  {/* Evidence Status Badge */}
                  <div>
                    {!hasObservations ? (
                      <span
                        data-testid={`status-badge-${state.skillId}`}
                        className="px-2 py-0.5 rounded text-[10px] font-mono uppercase tracking-wider border bg-white/5 text-[#9b9e9b] border-white/10 whitespace-nowrap"
                      >
                        Not assessed yet
                      </span>
                    ) : state.evidenceCount <= 2 ? (
                      <span
                        data-testid={`status-badge-${state.skillId}`}
                        className="px-2 py-0.5 rounded text-[10px] font-mono uppercase tracking-wider border bg-amber-500/10 text-amber-400 border-amber-500/20 whitespace-nowrap"
                      >
                        Limited evidence ({state.evidenceCount} {state.evidenceCount === 1 ? 'attempt' : 'attempts'})
                      </span>
                    ) : (
                      <span
                        data-testid={`status-badge-${state.skillId}`}
                        className="px-2 py-0.5 rounded text-[10px] font-mono uppercase tracking-wider border bg-emerald-500/10 text-emerald-400 border-emerald-500/20 whitespace-nowrap"
                      >
                        Observed ({state.evidenceCount} attempts)
                      </span>
                    )}
                  </div>
                </div>

                {/* Progress Bar & Value Display */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-[#9b9e9b] text-[11px]">Estimated Mastery:</span>
                    <span
                      data-testid={`mastery-value-${state.skillId}`}
                      className={hasObservations ? 'text-[#f0ece2] font-semibold' : 'text-[#9b9e9b] italic'}
                    >
                      {hasObservations ? `${percentageValue}%` : 'Not assessed yet'}
                    </span>
                  </div>

                  {/* Accessible Progress Indicator */}
                  <div
                    role="progressbar"
                    aria-valuenow={hasObservations ? Math.round(state.masteryProbability * 100) : 0}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`${skillName}: ${hasObservations ? `${percentageValue}% mastery belief` : 'Not assessed yet'}`}
                    className="w-full h-2 rounded-full bg-white/5 overflow-hidden border border-white/5 shadow-amber-inset"
                  >
                    <div
                      className={`h-full transition-all duration-500 ${
                        hasObservations
                          ? 'bg-gradient-to-r from-[#c0a77e] to-[#d8c39d]'
                          : 'bg-transparent'
                      }`}
                      style={{
                        width: hasObservations ? `${Math.min(100, Math.max(0, state.masteryProbability * 100))}%` : '0%',
                      }}
                    />
                  </div>
                </div>

                {/* Footer Metadata: Observations & Last Observed Timestamp */}
                <div className="pt-2 border-t border-white/5 flex items-center justify-between text-[11px] font-mono text-[#9b9e9b] flex-wrap gap-2">
                  <div className="flex items-center gap-1.5">
                    {hasObservations ? (
                      <CheckCircle2 size={12} className="text-emerald-400 shrink-0" />
                    ) : (
                      <BrainCircuit size={12} className="text-[#6d726e] shrink-0" />
                    )}
                    <span data-testid={`evidence-count-${state.skillId}`}>
                      {state.evidenceCount} eligible {state.evidenceCount === 1 ? 'observation' : 'observations'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 text-[#6d726e]">
                    <Clock size={11} className="shrink-0" />
                    <span data-testid={`last-observed-${state.skillId}`}>
                      {state.lastObservedAt ? (
                        `Last: ${new Date(state.lastObservedAt).toLocaleDateString()}`
                      ) : (
                        'No observations yet'
                      )}
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Sparkles,
  RefreshCw,
  AlertCircle,
  ExternalLink,
  BookOpen,
  Play,
  Layers,
  HelpCircle,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import type { Recommendation, RecommendationReasonCode } from '../types/recommendation';
import type { Problem, ProblemDifficulty } from '../types/problem';
import { apiClient, ApiError } from '../lib/apiClient';
import { SEED_PROBLEM_MAP } from '../data/problems';
import { SEED_SKILL_MAP } from '../data/skills';

export interface RecommendationsOverviewProps {
  /** Optional callback to open problem details modal */
  onSelectProblem?: (problem: Problem) => void;
  /** Optional callback to initiate an attempt for a recommended problem */
  onStartAttempt?: (problem: Problem) => void;
  /** Problem ID currently active in an attempt session, if any */
  activeProblemId?: string | null;
  /** Whether an attempt creation request is in flight */
  isStartingAttempt?: boolean;
  /** Increment trigger to refresh recommendations when an attempt completes */
  refreshTrigger?: number;
}

function getReasonCodeLabel(code: RecommendationReasonCode): { label: string; badgeClass: string } {
  switch (code) {
    case 'prerequisite_reinforcement':
      return {
        label: 'Prerequisite Scaffolding',
        badgeClass: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
      };
    case 'knowledge_gap_detected':
      return {
        label: 'Knowledge Gap',
        badgeClass: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
      };
    case 'diagnostic_baseline':
      return {
        label: 'Diagnostic Baseline',
        badgeClass: 'border-cyan-500/30 bg-cyan-500/10 text-cyan-300',
      };
    case 'confidence_building':
      return {
        label: 'Fluency Building',
        badgeClass: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
      };
    case 'spaced_repetition':
      return {
        label: 'Spaced Review',
        badgeClass: 'border-purple-500/30 bg-purple-500/10 text-purple-300',
      };
    case 'target_profile_alignment':
      return {
        label: 'Profile Alignment',
        badgeClass: 'border-zinc-500/30 bg-zinc-500/10 text-zinc-300',
      };
    default:
      return {
        label: 'Practice Focus',
        badgeClass: 'border-white/10 bg-white/5 text-[#f0ece2]',
      };
  }
}

function getDifficultyBadgeClass(difficulty: ProblemDifficulty): string {
  switch (difficulty) {
    case 'beginner':
      return 'bg-cyan-500/10 text-cyan-400 border-cyan-500/30';
    case 'easy':
      return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30';
    case 'medium':
      return 'bg-amber-500/10 text-amber-400 border-amber-500/30';
    case 'hard':
      return 'bg-rose-500/10 text-rose-400 border-rose-500/30';
    case 'expert':
      return 'bg-purple-500/10 text-purple-400 border-purple-500/30';
    default:
      return 'bg-white/10 text-[#f0ece2] border-white/20';
  }
}

function formatPlatformName(platform: string): string {
  switch (platform.toLowerCase()) {
    case 'leetcode':
      return 'LeetCode';
    case 'hackerrank':
      return 'HackerRank';
    case 'codeforces':
      return 'Codeforces';
    default:
      return platform.charAt(0).toUpperCase() + platform.slice(1);
  }
}

export const RecommendationsOverview: React.FC<RecommendationsOverviewProps> = ({
  onSelectProblem,
  onStartAttempt,
  activeProblemId = null,
  isStartingAttempt = false,
  refreshTrigger = 0,
}) => {
  const [recommendations, setRecommendations] = useState<readonly Recommendation[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isAuthExpired, setIsAuthExpired] = useState<boolean>(false);
  const [problemCache, setProblemCache] = useState<Record<string, Problem>>({});

  // Guard against concurrent overlapping fetches
  const isFetchingRef = useRef<boolean>(false);

  const fetchRecommendations = useCallback(async () => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    setIsLoading(true);
    setError(null);
    setIsAuthExpired(false);

    try {
      const response = await apiClient.getMyRecommendations({ limit: 5 });
      setRecommendations(response.items);

      // Resolve problem metadata for each recommended item
      const missingIds = response.items
        .map((r) => r.problemId)
        .filter((id) => !SEED_PROBLEM_MAP.has(id));

      if (missingIds.length > 0) {
        const fetchedEntries = await Promise.all(
          missingIds.map(async (id) => {
            try {
              const p = await apiClient.getProblem(id);
              return [id, p] as const;
            } catch {
              return null;
            }
          })
        );

        const newCache: Record<string, Problem> = {};
        for (const entry of fetchedEntries) {
          if (entry) {
            newCache[entry[0]] = entry[1];
          }
        }
        if (Object.keys(newCache).length > 0) {
          setProblemCache((prev) => ({ ...prev, ...newCache }));
        }
      }
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          setIsAuthExpired(true);
          setError('Your session has expired or authentication credentials are missing.');
        } else {
          setError(err.detail || err.title || 'Failed to load personalized recommendations.');
        }
      } else {
        setError('Network error while retrieving personalized recommendations.');
      }
      setRecommendations([]);
    } finally {
      setIsLoading(false);
      isFetchingRef.current = false;
    }
  }, []);

  useEffect(() => {
    fetchRecommendations();
  }, [fetchRecommendations, refreshTrigger]);

  return (
    <section
      aria-labelledby="recommendations-heading"
      className="space-y-6 pt-4 border-t border-white/10"
      data-testid="recommendations-overview-section"
    >
      {/* Section Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="eyebrow">
            Personalized Guidance <span className="eyebrow-line" />
          </p>
          <div className="flex items-center gap-3 flex-wrap">
            <h2
              id="recommendations-heading"
              className="text-2xl md:text-3xl font-serif italic text-[#f0ece2]"
            >
              Recommended Practice
            </h2>
            <span
              data-testid="recommendations-count-badge"
              className="px-2.5 py-0.5 rounded-full text-[11px] font-mono border border-[#c0a77e]/30 bg-[#c0a77e]/10 text-[#c0a77e]"
            >
              <Sparkles size={11} className="inline mr-1" />
              {recommendations.length > 0 ? `${recommendations.length} curated problems` : 'Adaptive Queue'}
            </span>
          </div>
          <p className="text-xs text-[#9b9e9b] max-w-2xl mt-1 leading-relaxed">
            Targeted problem practice generated dynamically from your Bayesian Knowledge Tracing (BKT) cognitive states and prerequisite scaffolding.
            These estimates represent developmental heuristics, not certified predictions of interview readiness.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchRecommendations}
          disabled={isLoading}
          data-testid="recommendations-refresh-btn"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono rounded-lg border border-white/10 bg-white/5 text-[#f0ece2] hover:bg-white/10 transition-colors disabled:opacity-50 cursor-pointer shrink-0 self-start md:self-auto"
          aria-label="Refresh recommendations"
        >
          <RefreshCw size={13} className={isLoading ? 'animate-spin text-[#c0a77e]' : 'text-[#c0a77e]'} />
          <span>Refresh Queue</span>
        </button>
      </div>

      {/* Model Notice / Transparent Guidance */}
      <div className="p-3.5 rounded-xl border border-white/5 bg-[#121517]/50 text-xs text-[#9b9e9b] flex items-start gap-2.5">
        <HelpCircle size={15} className="text-[#c0a77e] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="text-[#f0ece2] font-medium">How recommendations work:</strong>{' '}
          Unassessed skills are recommended to establish a diagnostic baseline. When foundational weaknesses are detected through active evidence,
          prerequisite scaffolding items are prioritized ahead of dependent topics.
        </p>
      </div>

      {/* Loading Skeleton State */}
      {isLoading && (
        <div
          data-testid="recommendations-loading"
          aria-busy="true"
          aria-label="Loading recommendations"
          className="grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          {[1, 2].map((n) => (
            <div
              key={n}
              className="p-5 rounded-xl border border-white/5 bg-[#121517] animate-pulse space-y-4"
            >
              <div className="flex justify-between items-center">
                <div className="h-4 bg-white/10 rounded w-1/4" />
                <div className="h-4 bg-white/10 rounded w-1/6" />
              </div>
              <div className="h-5 bg-white/15 rounded w-3/4" />
              <div className="h-3 bg-white/5 rounded w-full" />
              <div className="h-3 bg-white/5 rounded w-2/3" />
              <div className="pt-3 border-t border-white/5 flex justify-between items-center">
                <div className="h-4 bg-white/5 rounded w-1/3" />
                <div className="h-7 bg-white/10 rounded w-28" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Authentication Expired State */}
      {!isLoading && isAuthExpired && (
        <div
          role="alert"
          data-testid="recommendations-auth-expired"
          className="p-5 rounded-xl border border-amber-500/20 bg-amber-500/10 text-xs text-amber-300 flex flex-col md:flex-row md:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <AlertCircle size={18} className="text-amber-400 shrink-0 mt-0.5" />
            <div>
              <strong className="font-semibold text-sm text-amber-200 block mb-0.5">
                Authentication Required
              </strong>
              <p className="text-amber-300/90 leading-relaxed">
                Your session has expired or authentication credentials are missing. Please sign in to view your personalized practice recommendations.
              </p>
            </div>
          </div>
          <a
            href="/login"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/30 transition-colors shrink-0 self-start md:self-auto"
          >
            Sign in
          </a>
        </div>
      )}

      {/* Recoverable Error & Retry State */}
      {!isLoading && !isAuthExpired && error && (
        <div
          role="alert"
          data-testid="recommendations-error"
          className="p-5 rounded-xl border border-red-500/20 bg-red-500/10 text-xs text-red-300 flex flex-col md:flex-row md:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <AlertCircle size={18} className="text-red-400 shrink-0 mt-0.5" />
            <div>
              <strong className="font-semibold text-sm text-red-200 block mb-0.5">
                Unable to Load Recommendations
              </strong>
              <p className="text-red-300/90 leading-relaxed">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={fetchRecommendations}
            data-testid="recommendations-retry-btn"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-200 border border-red-500/30 transition-colors shrink-0 cursor-pointer self-start md:self-auto"
          >
            <RefreshCw size={13} />
            <span>Retry Recommendations</span>
          </button>
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !error && !isAuthExpired && recommendations.length === 0 && (
        <div
          data-testid="recommendations-empty"
          className="py-12 px-6 rounded-xl border border-white/5 bg-[#121517] text-center space-y-3"
        >
          <Layers size={24} className="text-[#6d726e] mx-auto" />
          <h3 className="text-sm font-medium text-[#f0ece2]">No Recommendations Pending</h3>
          <p className="text-xs text-[#9b9e9b] max-w-md mx-auto leading-relaxed">
            You have no pending problem recommendations right now. Either all foundational topics have demonstrated mastery or no practice items match your current profile. Explore the problem catalog below to continue practicing.
          </p>
        </div>
      )}

      {/* Main Recommendations List */}
      {!isLoading && !error && recommendations.length > 0 && (
        <div
          data-testid="recommendations-list"
          className="grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          {recommendations.map((rec, index) => {
            const problem = SEED_PROBLEM_MAP.get(rec.problemId) || problemCache[rec.problemId];
            const isCurrentActive = activeProblemId === rec.problemId;

            return (
              <article
                key={rec.id}
                data-testid={`recommendation-card-${rec.id}`}
                className="p-5 rounded-xl border border-white/10 bg-[#121517] hover:border-[#c0a77e]/60 transition-all flex flex-col justify-between group shadow-lg hover:shadow-xl hover:-translate-y-1 space-y-4"
              >
                <div>
                  {/* Top Header: Rank, Priority Score, and Primary Reason Code */}
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2">
                      <span
                        data-testid={`rec-rank-${rec.id}`}
                        className="px-2 py-0.5 rounded text-[11px] font-mono font-medium border border-[#c0a77e]/40 bg-[#c0a77e]/15 text-[#f0ece2]"
                      >
                        #{index + 1} Priority
                      </span>
                      <span className="text-[11px] font-mono text-[#9b9e9b] bg-white/5 px-2 py-0.5 rounded border border-white/5">
                        Score: {rec.priorityScore.toFixed(1)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {rec.reasonCodes.map((code) => {
                        const { label, badgeClass } = getReasonCodeLabel(code);
                        return (
                          <span
                            key={code}
                            data-testid={`rec-reason-badge-${code}`}
                            className={`px-2 py-0.5 rounded text-[10px] font-mono border uppercase tracking-wider ${badgeClass}`}
                          >
                            {label}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  {/* Problem Title & Resolution */}
                  {problem ? (
                    <div>
                      <div className="flex items-baseline justify-between gap-2 mb-1">
                        <h3 className="text-base font-semibold text-[#f0ece2] group-hover:text-[#c0a77e] transition-colors">
                          {problem.title}
                        </h3>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-medium border capitalize ${getDifficultyBadgeClass(
                            problem.difficulty
                          )}`}
                        >
                          {problem.difficulty}
                        </span>
                      </div>
                      <p className="text-[11px] font-mono text-[#6d726e] mb-2.5">
                        {formatPlatformName(problem.platform)} &bull; ID: {problem.id}
                      </p>
                    </div>
                  ) : (
                    /* Safe Missing Metadata Fallback */
                    <div
                      data-testid={`rec-fallback-${rec.id}`}
                      className="p-2.5 rounded-lg border border-amber-500/20 bg-amber-500/5 mb-3"
                    >
                      <div className="flex items-center gap-2 text-amber-400 text-xs font-mono mb-1">
                        <AlertTriangle size={13} />
                        <span>Problem ID: {rec.problemId}</span>
                      </div>
                      <p className="text-[11px] text-[#9b9e9b]">
                        Problem metadata currently unavailable in local catalog.
                      </p>
                    </div>
                  )}

                  {/* Pedagogical Rationale Explanation */}
                  <div className="p-3 rounded-lg border border-white/5 bg-black/30 text-xs text-[#f0ece2]/90 leading-relaxed mb-3">
                    <p data-testid={`rec-rationale-${rec.id}`}>
                      {rec.rationale}
                    </p>
                  </div>

                  {/* Target Skills Badges */}
                  <div className="space-y-1.5">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#6d726e] block">
                      Targeted Skills:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {rec.targetSkillIds.map((sid) => {
                        const skillDef = SEED_SKILL_MAP.get(sid);
                        const skillName = skillDef?.name || sid.replace(/^skill_/, '').replace(/_/g, ' ');

                        return (
                          <span
                            key={sid}
                            data-testid={`rec-target-skill-${sid}`}
                            className="inline-flex items-center gap-1 text-[11px] font-mono bg-white/5 text-[#f0ece2] px-2 py-0.5 rounded border border-white/10"
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-[#c0a77e]" />
                            {skillName}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Footer Actions */}
                <div className="pt-3 border-t border-white/5 flex items-center justify-between gap-2 mt-auto">
                  <div className="flex items-center gap-2">
                    {problem?.isUrlVerified && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 font-mono">
                        <CheckCircle2 size={12} /> Verified
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {problem?.externalUrl && (
                      <a
                        href={problem.externalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-testid={`rec-ext-link-${rec.id}`}
                        aria-label={`Open ${problem.title} on ${formatPlatformName(problem.platform)} (opens in new tab)`}
                        className="text-[#9b9e9b] hover:text-[#f0ece2] p-1.5 rounded hover:bg-white/5 transition-colors"
                        title={`Open on ${formatPlatformName(problem.platform)}`}
                      >
                        <ExternalLink size={14} />
                      </a>
                    )}

                    {problem && onSelectProblem && (
                      <button
                        type="button"
                        onClick={() => onSelectProblem(problem)}
                        data-testid={`rec-details-btn-${rec.id}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#161a1d] hover:bg-[#1f2428] text-[#f0ece2] border border-white/10 hover:border-[#c0a77e]/50 transition-all cursor-pointer shadow-sm active:translate-y-0.5"
                        aria-label={`View details for ${problem.title}`}
                      >
                        <BookOpen size={13} />
                        Details
                      </button>
                    )}

                    {isCurrentActive ? (
                      <span
                        data-testid={`rec-active-badge-${rec.id}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-mono font-medium text-emerald-400 bg-emerald-500/10 border border-emerald-500/30"
                      >
                        In Progress
                      </span>
                    ) : problem && onStartAttempt ? (
                      <button
                        type="button"
                        onClick={() => onStartAttempt(problem)}
                        disabled={isStartingAttempt}
                        data-testid={`rec-start-btn-${rec.id}`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-b from-[#d4bc94] to-[#c0a77e] hover:from-[#e4cca4] hover:to-[#d4bc94] text-[#0a0c0d] border border-[#c0a77e] transition-all cursor-pointer disabled:opacity-50 shadow-md active:translate-y-0.5"
                        aria-label={`Start attempt for ${problem.title}`}
                      >
                        <Play size={11} fill="currentColor" />
                        Start Practice
                      </button>
                    ) : null}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};

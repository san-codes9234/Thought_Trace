import React, { useEffect, useState, useCallback } from 'react';
import {
  X,
  ExternalLink,
  AlertTriangle,
  CheckCircle2,
  Layers,
  Code2,
  Calendar,
  RefreshCw,
  Info,
} from 'lucide-react';
import type { Problem, ProblemDifficulty } from '../types/problem';
import { apiClient, ApiError } from '../lib/apiClient';
import { SEED_SKILL_MAP } from '../data/skills';
import { VenomButton } from './VenomButton';

interface ProblemDetailModalProps {
  problemId: string;
  onClose: () => void;
  onStartAttempt?: (problem: Problem) => void;
  isCurrentActive?: boolean;
  isStartingAttempt?: boolean;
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

export const ProblemDetailModal: React.FC<ProblemDetailModalProps> = ({
  problemId,
  onClose,
  onStartAttempt,
  isCurrentActive,
  isStartingAttempt,
}) => {
  const [problem, setProblem] = useState<Problem | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchDetails = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await apiClient.getProblem(problemId);
      setProblem(data);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.detail || err.title || 'Failed to retrieve problem details.');
      } else {
        setError('Network failure while retrieving problem details.');
      }
    } finally {
      setIsLoading(false);
    }
  }, [problemId]);

  useEffect(() => {
    fetchDetails();
  }, [fetchDetails]);

  // Handle escape key to close modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="problem-detail-title"
      data-testid="problem-detail-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[#c0a77e]/40 bg-gradient-to-b from-[#281a13]/80 via-[#141719] to-[#121517] p-6 md:p-8 shadow-amber-xl text-[#f0ece2]">
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dialog"
          className="absolute top-5 right-5 p-2 rounded-lg text-[#9b9e9b] hover:text-[#f0ece2] hover:bg-white/5 transition-colors cursor-pointer"
        >
          <X size={18} />
        </button>

        {isLoading && (
          <div className="py-16 text-center space-y-3" aria-live="polite">
            <RefreshCw size={24} className="animate-spin text-[#c0a77e] mx-auto" />
            <p className="text-sm text-[#9b9e9b]">Loading problem details from API...</p>
          </div>
        )}

        {error && !isLoading && (
          <div className="py-12 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-400 mx-auto flex items-center justify-center">
              <AlertTriangle size={24} />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[#f0ece2] mb-1">
                Unable to Load Problem
              </h3>
              <p className="text-xs text-[#9b9e9b] max-w-md mx-auto">{error}</p>
            </div>
            <button
              type="button"
              onClick={fetchDetails}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-[#c0a77e] text-[#0a0c0d] hover:bg-[#d4bc94] transition-colors cursor-pointer"
            >
              <RefreshCw size={13} />
              Retry
            </button>
          </div>
        )}

        {problem && !isLoading && !error && (
          <div className="space-y-6">
            {/* Header info */}
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span
                  className={`px-2.5 py-0.5 rounded text-xs font-medium border capitalize ${getDifficultyBadgeClass(
                    problem.difficulty
                  )}`}
                >
                  {problem.difficulty}
                </span>
                <span className="text-xs font-mono text-[#c0a77e] bg-[#c0a77e]/10 px-2 py-0.5 rounded border border-[#c0a77e]/20">
                  {formatPlatformName(problem.platform)}
                </span>
                <span className="text-xs font-mono text-[#9b9e9b] bg-white/5 px-2 py-0.5 rounded border border-white/5">
                  Normalized Difficulty: {problem.normalizedDifficulty.toFixed(1)} / 5.0
                </span>
                {problem.isDevelopmentSeed && (
                  <span className="text-[11px] font-mono text-[#9b9e9b] bg-white/5 px-2 py-0.5 rounded border border-white/5">
                    Development Seed
                  </span>
                )}
              </div>

              <h2
                id="problem-detail-title"
                className="text-2xl font-serif text-[#f0ece2] mb-1"
              >
                {problem.title}
              </h2>
              <p className="text-xs font-mono text-[#6d726e]">
                Catalog Identifier: {problem.id}
              </p>
            </div>

            {/* Summary */}
            <div className="p-4 rounded-xl bg-white/[0.03] border border-white/5 space-y-1.5">
              <span className="text-[11px] font-mono uppercase tracking-wider text-[#c0a77e]">
                Curated Problem Summary
              </span>
              <p className="text-sm text-[#f0ece2]/90 leading-relaxed">
                {problem.summary}
              </p>
            </div>

            {/* Knowledge Component Mappings */}
            <div>
              <div className="flex items-center gap-2 mb-3">
                <Layers size={15} className="text-[#c0a77e]" />
                <h3 className="text-sm font-semibold text-[#f0ece2]">
                  Target Knowledge Components (KCs)
                </h3>
              </div>

              <div className="space-y-2">
                {problem.skillMappings.map((mapping) => {
                  const skill = SEED_SKILL_MAP.get(mapping.skillId);
                  const isPrimary = mapping.relationship === 'primary';

                  return (
                    <div
                      key={`${mapping.problemId}-${mapping.skillId}`}
                      className="p-3 rounded-lg border border-white/5 bg-white/[0.02] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-mono uppercase tracking-wider border ${
                              isPrimary
                                ? 'bg-[#c0a77e]/20 text-[#c0a77e] border-[#c0a77e]/30'
                                : 'bg-white/5 text-[#9b9e9b] border-white/10'
                            }`}
                          >
                            {mapping.relationship}
                          </span>
                          <span className="text-sm font-medium text-[#f0ece2]">
                            {skill?.name || mapping.skillId}
                          </span>
                        </div>
                        {skill?.definition && (
                          <p className="text-xs text-[#9b9e9b] mt-1 line-clamp-2">
                            {skill.definition}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-3 sm:text-right shrink-0">
                        <div className="text-xs font-mono text-[#c0a77e]">
                          Weight: {Math.round(mapping.weight * 100)}% ({mapping.weight})
                        </div>
                        <span className="text-[10px] font-mono text-[#6d726e] capitalize bg-white/5 px-1.5 py-0.5 rounded">
                          {mapping.provenance.replace('_', ' ')}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Supported languages and prerequisites */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-3 rounded-lg bg-white/[0.02] border border-white/5">
                <div className="flex items-center gap-1.5 text-xs text-[#9b9e9b] mb-2 font-mono">
                  <Code2 size={13} className="text-[#c0a77e]" />
                  <span>Supported Languages</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {problem.supportedLanguages.length > 0 ? (
                    problem.supportedLanguages.map((lang) => (
                      <span
                        key={lang}
                        className="px-2 py-0.5 rounded text-[11px] font-mono bg-white/5 text-[#f0ece2] border border-white/10 uppercase"
                      >
                        {lang}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-[#6d726e]">Not specified</span>
                  )}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-white/[0.02] border border-white/5">
                <div className="flex items-center gap-1.5 text-xs text-[#9b9e9b] mb-2 font-mono">
                  <Calendar size={13} className="text-[#c0a77e]" />
                  <span>Catalog Status & Metadata</span>
                </div>
                <div className="text-xs text-[#9b9e9b] space-y-1">
                  <div>
                    Status:{' '}
                    <span className="text-[#f0ece2] font-mono uppercase">
                      {problem.status}
                    </span>
                  </div>
                  <div>
                    Prerequisites:{' '}
                    <span className="text-[#f0ece2] font-mono">
                      {problem.prerequisiteSkillIds.length > 0
                        ? problem.prerequisiteSkillIds.join(', ')
                        : 'None'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* External Platform Link & Unverified Notice */}
            <div className="p-4 rounded-xl border border-white/10 bg-white/[0.02] space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <ExternalLink size={16} className="text-[#c0a77e]" />
                  <span className="text-sm font-medium text-[#f0ece2]">
                    External Platform Problem Link
                  </span>
                </div>

                {problem.isUrlVerified ? (
                  <span className="inline-flex items-center gap-1 text-xs text-emerald-400 font-mono">
                    <CheckCircle2 size={13} /> URL Verified
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs text-amber-400 font-mono bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                    <AlertTriangle size={13} /> URL Unverified
                  </span>
                )}
              </div>

              {!problem.isUrlVerified && (
                <div className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-500/5 border border-amber-500/20 text-xs text-amber-300/90 leading-relaxed">
                  <AlertTriangle size={15} className="text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <strong className="font-semibold block text-amber-300">
                      Unverified External Link
                    </strong>
                    Automated verification checks were blocked for this external platform URL during catalog compilation. We do not scrape third-party platforms or guarantee live endpoint availability.
                  </div>
                </div>
              )}

              {problem.externalUrl ? (
                <a
                  href={problem.externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-between w-full px-3.5 py-2.5 rounded-lg text-xs font-mono bg-white/5 hover:bg-white/10 text-[#c0a77e] hover:text-[#f0ece2] border border-white/10 transition-colors group"
                >
                  <span className="truncate mr-2">{problem.externalUrl}</span>
                  <ExternalLink size={14} className="shrink-0 group-hover:translate-x-0.5 transition-transform" />
                </a>
              ) : (
                <p className="text-xs text-[#6d726e]">No external URL provided.</p>
              )}
            </div>

            {/* Attempt Session Actions */}
            <div className="pt-2 flex items-center justify-between gap-3 border-t border-white/5">
              {isCurrentActive ? (
                <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-mono font-medium text-emerald-400 bg-emerald-500/10 border border-emerald-500/30">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Attempt Session Currently In Progress
                </span>
              ) : onStartAttempt ? (
                <VenomButton
                  type="button"
                  onClick={() => onStartAttempt(problem)}
                  disabled={isStartingAttempt}
                  data-testid="modal-start-attempt-button"
                  label="Start Practicing This Problem"
                  size={42}
                  stageHeight={58}
                  stageWidth={230}
                />
              ) : null}

              <div className="flex items-center gap-1.5 text-[11px] text-[#9b9e9b]">
                <Info size={13} className="text-[#c0a77e] shrink-0" />
                <span>
                  Self-reported attempt workflow enabled.
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

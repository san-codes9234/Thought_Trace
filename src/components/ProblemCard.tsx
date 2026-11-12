import React from 'react';
import { ExternalLink, AlertTriangle, CheckCircle2, BookOpen, Layers, Play } from 'lucide-react';
import type { Problem, ProblemDifficulty } from '../types/problem';
import { SEED_SKILL_MAP } from '../data/skills';

interface ProblemCardProps {
  problem: Problem;
  onSelect: (problem: Problem) => void;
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

export const ProblemCard: React.FC<ProblemCardProps> = ({
  problem,
  onSelect,
  onStartAttempt,
  isCurrentActive = false,
  isStartingAttempt = false,
}) => {
  const primaryMappings = problem.skillMappings.filter((m) => m.relationship === 'primary');
  const secondaryMappings = problem.skillMappings.filter((m) => m.relationship === 'secondary');

  return (
    <article
      data-testid={`problem-card-${problem.id}`}
      className="p-5 rounded-xl border border-white/10 bg-[#121517] hover:border-[#c0a77e]/60 transition-all flex flex-col justify-between group shadow-lg hover:shadow-xl hover:-translate-y-1"
    >
      <div>
        {/* Header: Platform, Difficulty, and Development Seed badge */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <span
              className={`px-2 py-0.5 rounded text-[11px] font-medium border capitalize ${getDifficultyBadgeClass(
                problem.difficulty
              )}`}
            >
              {problem.difficulty}
            </span>
            <span className="text-[11px] font-mono text-[#9b9e9b] bg-white/5 px-2 py-0.5 rounded border border-white/5">
              Score: {problem.normalizedDifficulty.toFixed(1)}/5.0
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-mono text-[#c0a77e] bg-[#c0a77e]/10 px-2 py-0.5 rounded border border-[#c0a77e]/20">
              {formatPlatformName(problem.platform)}
            </span>
            {problem.isDevelopmentSeed && (
              <span className="text-[10px] font-mono text-[#9b9e9b] bg-white/5 px-1.5 py-0.5 rounded border border-white/5">
                Seed
              </span>
            )}
          </div>
        </div>

        {/* Title and ID */}
        <h3 className="text-base font-semibold text-[#f0ece2] group-hover:text-[#c0a77e] transition-colors mb-1">
          {problem.title}
        </h3>
        <p className="text-[11px] font-mono text-[#6d726e] mb-2.5">
          ID: {problem.id}
        </p>

        {/* Summary */}
        <p className="text-xs text-[#9b9e9b] leading-relaxed mb-4 line-clamp-2">
          {problem.summary}
        </p>

        {/* Mapped Skills */}
        <div className="space-y-1.5 mb-4">
          <div className="flex items-center gap-1 text-[11px] text-[#6d726e] font-mono">
            <Layers size={12} />
            <span>Target Knowledge Components:</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {primaryMappings.map((m) => {
              const skillName = SEED_SKILL_MAP.get(m.skillId)?.name || m.skillId;
              return (
                <span
                  key={`${m.problemId}-${m.skillId}`}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] bg-[#c0a77e]/15 text-[#f0ece2] border border-[#c0a77e]/30 font-sans"
                  title={`Primary KC: ${skillName} (${Math.round(m.weight * 100)}% weight)`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-[#c0a77e]" />
                  {skillName}
                  <span className="text-[10px] text-[#c0a77e] font-mono">
                    {Math.round(m.weight * 100)}%
                  </span>
                </span>
              );
            })}
            {secondaryMappings.map((m) => {
              const skillName = SEED_SKILL_MAP.get(m.skillId)?.name || m.skillId;
              return (
                <span
                  key={`${m.problemId}-${m.skillId}`}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] bg-white/5 text-[#9b9e9b] border border-white/10 font-sans"
                  title={`Secondary KC: ${skillName} (${Math.round(m.weight * 100)}% weight)`}
                >
                  {skillName}
                  <span className="text-[10px] text-[#6d726e] font-mono">
                    {Math.round(m.weight * 100)}%
                  </span>
                </span>
              );
            })}
          </div>
        </div>
      </div>

      {/* Footer: Verification status and Inspect button */}
      <div className="pt-3 border-t border-white/5 flex items-center justify-between gap-2 mt-auto">
        <div className="flex items-center gap-1">
          {problem.isUrlVerified ? (
            <span
              className="inline-flex items-center gap-1 text-[11px] text-emerald-400 font-mono"
              title="External URL verified active"
            >
              <CheckCircle2 size={12} /> URL Verified
            </span>
          ) : (
            <span
              className="inline-flex items-center gap-1 text-[11px] text-amber-400/90 font-mono"
              title="Automated link verification checks were blocked"
            >
              <AlertTriangle size={12} /> URL Unverified
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {problem.externalUrl && (
            <a
              href={problem.externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Open ${problem.title} on ${formatPlatformName(problem.platform)} (opens in new tab)`}
              className="text-[#9b9e9b] hover:text-[#f0ece2] p-1.5 rounded hover:bg-white/5 transition-colors"
              title={`Open on ${formatPlatformName(problem.platform)}`}
            >
              <ExternalLink size={14} />
            </a>
          )}
          <button
            type="button"
            onClick={() => onSelect(problem)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#161a1d] hover:bg-[#1f2428] text-[#f0ece2] border border-white/10 hover:border-[#c0a77e]/50 transition-all cursor-pointer shadow-sm active:translate-y-0.5"
            aria-label={`View details for ${problem.title}`}
          >
            <BookOpen size={13} />
            Details
          </button>
          {isCurrentActive ? (
            <span
              data-testid={`active-badge-${problem.id}`}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-mono font-medium text-emerald-400 bg-emerald-500/10 border border-emerald-500/30"
            >
              In Progress
            </span>
          ) : onStartAttempt ? (
            <button
              type="button"
              onClick={() => onStartAttempt(problem)}
              disabled={isStartingAttempt}
              data-testid={`start-attempt-${problem.id}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-b from-[#d4bc94] to-[#c0a77e] hover:from-[#e4cca4] hover:to-[#d4bc94] text-[#0a0c0d] border border-[#c0a77e] transition-all cursor-pointer disabled:opacity-50 shadow-md active:translate-y-0.5"
              aria-label={`Start attempt for ${problem.title}`}
            >
              <Play size={11} fill="currentColor" />
              Start Attempt
            </button>
          ) : null}
        </div>
      </div>
    </article>
  );
};

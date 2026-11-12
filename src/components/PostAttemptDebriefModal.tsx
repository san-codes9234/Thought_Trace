import React, { useEffect, useRef } from 'react';
import {
  X,
  CheckCircle2,
  AlertCircle,
  Clock,
  Layers,
  AlertTriangle,
  Info,
  ArrowRight,
  BookOpen,
  Code2,
  Sparkles,
} from 'lucide-react';
import type { Problem, ProblemDifficulty } from '../types/problem';
import type { SubmissionOutcome } from '../types/attempt';
import { getProblemEditorial } from '../data/problemEditorials';
import { SEED_SKILL_MAP } from '../data/skills';
import { VenomButton } from './VenomButton';

export interface PostAttemptDebriefModalProps {
  /** The problem attempted by the student */
  problem: Problem;
  /** The recorded outcome from the completed attempt */
  outcome: SubmissionOutcome;
  /** Callback invoked when the student dismisses the debrief */
  onClose: () => void;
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

interface OutcomeFraming {
  badgeLabel: string;
  badgeClass: string;
  icon: React.ReactNode;
  heading: string;
  framingText: string;
}

function getOutcomeFraming(outcome: SubmissionOutcome): OutcomeFraming {
  switch (outcome) {
    case 'accepted':
      return {
        badgeLabel: 'Accepted / Solved',
        badgeClass: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
        icon: <CheckCircle2 size={15} className="text-emerald-400 shrink-0" />,
        heading: 'Compare your implementation against the canonical benchmark',
        framingText:
          'An accepted attempt confirms your code passed the test suite. Review the canonical pattern below to verify whether your time and auxiliary space complexities matched optimal bounds or relied on accidental overhead.',
      };
    case 'wrong_answer':
      return {
        badgeLabel: 'Wrong Answer',
        badgeClass: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
        icon: <AlertCircle size={15} className="text-rose-400 shrink-0" />,
        heading: 'Review core pattern invariants and edge cases',
        framingText:
          'Your solution produced an incorrect result on one or more test cases. While this outcome does not pinpoint the exact source of your error, reviewing the canonical approach and common pitfalls below helps isolate logical gaps.',
      };
    case 'time_limit_exceeded':
      return {
        badgeLabel: 'Time Limit Exceeded',
        badgeClass: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
        icon: <Clock size={15} className="text-amber-400 shrink-0" />,
        heading: 'Evaluate asymptotic scaling and bottleneck loops',
        framingText:
          'Your solution exceeded execution time limits. Review the expected time complexity below and determine whether your approach scaled with redundant nested loops, unmemoized recursions, or excessive traversals.',
      };
    case 'memory_limit_exceeded':
      return {
        badgeLabel: 'Memory Limit Exceeded',
        badgeClass: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
        icon: <Layers size={15} className="text-amber-400 shrink-0" />,
        heading: 'Inspect auxiliary data structures and recursion depth',
        framingText:
          'Your solution exceeded memory constraints. Review the auxiliary space analysis below to see how state can be compressed, evaluated in-place, or maintained with rolling variables rather than full buffers.',
      };
    case 'runtime_error':
      return {
        badgeLabel: 'Runtime Error',
        badgeClass: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
        icon: <AlertTriangle size={15} className="text-rose-400 shrink-0" />,
        heading: 'Examine boundary conditions and null dereferences',
        framingText:
          'Your solution terminated with an unhandled runtime error. Check the common pitfalls below for classic traps such as null pointers, off-by-one array indices, division by zero, or recursion stack overflow.',
      };
    case 'unknown':
    case 'unverified':
    default:
      return {
        badgeLabel: 'Session Complete',
        badgeClass: 'bg-white/10 text-[#f0ece2] border-white/20',
        icon: <Info size={15} className="text-[#c0a77e] shrink-0" />,
        heading: 'Review the canonical pattern and complexity characteristics',
        framingText:
          'Review the structured pedagogical breakdown below to solidify your understanding of this problem\'s optimal algorithmic approach.',
      };
  }
}

export const PostAttemptDebriefModal: React.FC<PostAttemptDebriefModalProps> = ({
  problem,
  outcome,
  onClose,
}) => {
  const returnButtonRef = useRef<HTMLButtonElement>(null);
  const editorial = getProblemEditorial(problem.id);
  const framing = getOutcomeFraming(outcome);

  useEffect(() => {
    // Keyboard accessibility: Escape key closes modal
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    // Autofocus primary return button for keyboard users
    returnButtonRef.current?.focus();

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="debrief-modal-title"
      data-testid="post-attempt-debrief-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fade-in"
    >
      <div className="relative w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-2xl border border-[#c0a77e]/45 bg-gradient-to-b from-[#281a13]/85 via-[#141719] to-[#121517] p-6 md:p-8 shadow-amber-xl text-[#f0ece2] space-y-6">
        {/* Top Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close pedagogical debrief"
          data-testid="debrief-close-icon-button"
          className="absolute top-5 right-5 p-2 rounded-lg text-[#9b9e9b] hover:text-[#f0ece2] hover:bg-white/5 transition-colors cursor-pointer"
        >
          <X size={18} />
        </button>

        {/* Header: Eyebrow + Problem Title + Difficulty */}
        <div className="space-y-2 pr-8">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-[#c0a77e]/15 text-[#c0a77e] border border-[#c0a77e]/30 flex items-center gap-1">
              <Sparkles size={11} />
              Pedagogical Debrief
            </span>
            <span
              className={`px-2 py-0.5 rounded text-xs font-medium border capitalize ${getDifficultyBadgeClass(
                problem.difficulty
              )}`}
            >
              {problem.difficulty}
            </span>
            <span className="text-xs font-mono text-[#9b9e9b]">
              Catalog ID: {problem.id}
            </span>
          </div>

          <h2 id="debrief-modal-title" className="text-2xl md:text-3xl font-serif text-[#f0ece2]">
            {problem.title}
          </h2>

          {/* Primary & Secondary Knowledge Component Tags */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {problem.skillMappings.map((mapping) => {
              const skill = SEED_SKILL_MAP.get(mapping.skillId);
              const isPrimary = mapping.relationship === 'primary';
              return (
                <span
                  key={mapping.skillId}
                  className={`text-[11px] font-mono px-2 py-0.5 rounded border ${
                    isPrimary
                      ? 'bg-[#c0a77e]/15 text-[#c0a77e] border-[#c0a77e]/30'
                      : 'bg-white/5 text-[#9b9e9b] border-white/10'
                  }`}
                >
                  {isPrimary ? 'Primary: ' : 'Secondary: '}
                  {skill?.name || mapping.skillId}
                </span>
              );
            })}
          </div>
        </div>

        {/* Outcome-Aware Context Card */}
        <div
          data-testid="outcome-framing-card"
          className={`p-4 rounded-xl border flex flex-col sm:flex-row items-start gap-3.5 ${
            outcome === 'accepted'
              ? 'bg-emerald-500/5 border-emerald-500/25'
              : outcome === 'wrong_answer'
              ? 'bg-rose-500/5 border-rose-500/25'
              : outcome === 'time_limit_exceeded' || outcome === 'memory_limit_exceeded'
              ? 'bg-amber-500/5 border-amber-500/25'
              : 'bg-white/[0.03] border-white/10'
          }`}
        >
          <div className="flex items-center gap-2 shrink-0 sm:pt-0.5">
            <span
              className={`px-2 py-0.5 rounded text-xs font-mono font-medium border inline-flex items-center gap-1.5 ${framing.badgeClass}`}
            >
              {framing.icon}
              {framing.badgeLabel}
            </span>
          </div>
          <div className="space-y-1">
            <h3 className="text-xs font-semibold text-[#f0ece2]">
              {framing.heading}
            </h3>
            <p className="text-xs text-[#9b9e9b] leading-relaxed">
              {framing.framingText}
            </p>
          </div>
        </div>

        {/* Main Editorial Content or Graceful Fallback */}
        {editorial ? (
          <div className="space-y-6 pt-1">
            {/* Canonical Approach & Pattern */}
            <div className="p-4 rounded-xl bg-white/[0.02] border border-white/5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-mono uppercase tracking-wider text-[#c0a77e] flex items-center gap-1.5">
                  <BookOpen size={13} />
                  Canonical Approach
                </span>
                <span className="text-xs font-mono text-[#c0a77e] bg-[#c0a77e]/10 px-2 py-0.5 rounded border border-[#c0a77e]/20">
                  Pattern: {editorial.dsaPattern}
                </span>
              </div>
              <h4 className="text-base font-semibold text-[#f0ece2]">
                {editorial.canonicalApproachName}
              </h4>
              <p className="text-xs text-[#f0ece2]/90 leading-relaxed">
                {editorial.intuition}
              </p>
            </div>

            {/* Asymptotic Complexity Analysis */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Time Complexity */}
              <div className="p-4 rounded-xl bg-white/[0.02] border border-white/5 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono text-[#9b9e9b] uppercase">
                    Time Complexity
                  </span>
                  <span className="text-xs font-mono font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/25">
                    {editorial.timeComplexity}
                  </span>
                </div>
                <p className="text-[11px] text-[#9b9e9b] leading-relaxed pt-1">
                  {editorial.complexityAssumptions}
                </p>
              </div>

              {/* Auxiliary Space Complexity */}
              <div className="p-4 rounded-xl bg-white/[0.02] border border-white/5 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono text-[#9b9e9b] uppercase">
                    Auxiliary Space
                  </span>
                  <span className="text-xs font-mono font-bold text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded border border-cyan-500/25">
                    {editorial.auxiliarySpaceComplexity}
                  </span>
                </div>
                <p className="text-[11px] text-[#9b9e9b] leading-relaxed pt-1">
                  Excludes input buffer. Measures extra memory allocated by auxiliary data structures or call stack.
                </p>
              </div>
            </div>

            {/* Language-Neutral Pseudocode */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs text-[#9b9e9b] font-mono">
                <Code2 size={14} className="text-[#c0a77e]" />
                <span>Canonical Algorithmic Pseudocode</span>
              </div>
              <pre
                data-testid="debrief-pseudocode-block"
                className="p-4 rounded-xl bg-black/50 border border-white/10 font-mono text-xs text-[#f0ece2] overflow-x-auto leading-relaxed whitespace-pre"
              >
                {editorial.pseudocode}
              </pre>
            </div>

            {/* Common Pitfalls & Edge Cases */}
            <div className="space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs text-[#9b9e9b] font-mono">
                <AlertTriangle size={14} className="text-amber-400" />
                <span>Common Pitfalls & Boundary Edge Cases</span>
              </div>
              <div className="space-y-2">
                {editorial.commonPitfalls.map((pitfall, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-lg border border-amber-500/15 bg-amber-500/[0.03] text-xs text-[#f0ece2]/90 flex items-start gap-2.5 leading-relaxed"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0 mt-1.5" />
                    <span>{pitfall}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Alternative Approach Trade-Offs (if present) */}
            {editorial.alternativeTradeoffs && (
              <div className="p-3.5 rounded-xl border border-white/5 bg-white/[0.02] text-xs text-[#9b9e9b] leading-relaxed space-y-1">
                <span className="font-mono text-[10px] uppercase text-[#c0a77e] block font-semibold">
                  Alternative Approaches & Trade-Offs
                </span>
                <p>{editorial.alternativeTradeoffs}</p>
              </div>
            )}
          </div>
        ) : (
          /* Graceful Fallback if Editorial Missing */
          <div
            data-testid="debrief-fallback-notice"
            className="p-6 rounded-xl border border-white/10 bg-white/[0.02] space-y-3 text-center my-4"
          >
            <BookOpen size={24} className="mx-auto text-[#c0a77e]" />
            <h4 className="text-sm font-semibold text-[#f0ece2]">
              Curriculum Review in Progress
            </h4>
            <p className="text-xs text-[#9b9e9b] max-w-md mx-auto leading-relaxed">
              The canonical pedagogical debrief for this problem is currently undergoing expert curriculum review. In the meantime, review the target knowledge components and problem constraints shown above.
            </p>
          </div>
        )}

        {/* Footer Actions */}
        <div className="pt-4 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3">
          <span className="text-[11px] text-[#9b9e9b] flex items-center gap-1.5">
            <Info size={13} className="text-[#c0a77e] shrink-0" />
            <span>Attempt record is durably saved. Close to view updated workspace.</span>
          </span>

          <VenomButton
            label="Return to Workspace"
            size={42}
            stageHeight={56}
            stageWidth={220}
            onClick={onClose}
            buttonRef={returnButtonRef}
            data-testid="debrief-return-workspace-button"
          >
            <span>Return to Workspace</span>
            <ArrowRight size={14} />
          </VenomButton>
        </div>
      </div>
    </div>
  );
};

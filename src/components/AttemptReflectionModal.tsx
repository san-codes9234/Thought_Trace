import React, { useState } from 'react';
import {
  X,
  CheckCircle,
  AlertCircle,
  Sparkles,
  RefreshCw,
  Info,
} from 'lucide-react';
import type {
  Attempt,
  SubmissionOutcome,
  AIAssistanceLevel,
} from '../types/attempt';
import type { AttemptUpdatePayload } from '../lib/apiClient';
import type { Problem } from '../types/problem';
import { formatElapsedSeconds } from '../utils/time';
import { VenomButton } from './VenomButton';

interface AttemptReflectionModalProps {
  attempt: Attempt;
  problem: Problem | null;
  onClose: () => void;
  onSubmit: (payload: AttemptUpdatePayload) => Promise<void>;
  isSubmitting: boolean;
}

const OUTCOME_OPTIONS: { value: SubmissionOutcome; label: string; desc: string }[] = [
  { value: 'accepted', label: 'Accepted / Solved', desc: 'Solution passed all test cases' },
  { value: 'wrong_answer', label: 'Wrong Answer', desc: 'Failed test case(s) or incorrect output' },
  { value: 'time_limit_exceeded', label: 'Time Limit Exceeded', desc: 'Exceeded execution time constraints' },
  { value: 'memory_limit_exceeded', label: 'Memory Limit Exceeded', desc: 'Exceeded memory usage limit' },
  { value: 'runtime_error', label: 'Runtime Error', desc: 'Unhandled exception or crash' },
  { value: 'unknown', label: 'Unknown / Other', desc: 'Outcome not verified or other terminal state' },
];

const AI_LEVEL_OPTIONS: { value: AIAssistanceLevel; label: string; desc: string }[] = [
  { value: 'none', label: 'No AI Assistance', desc: 'Solved purely independently' },
  { value: 'conceptual_hint', label: 'Conceptual Hint', desc: 'High-level algorithm or approach guidance' },
  { value: 'syntax_debugging', label: 'Syntax & Debugging', desc: 'Helped resolve compiler/language errors' },
  { value: 'partial_solution', label: 'Partial Pseudocode', desc: 'Generated pseudocode or algorithm skeleton' },
  { value: 'full_solution_generated', label: 'Full Solution Generated', desc: 'AI produced executable solution' },
];

export const AttemptReflectionModal: React.FC<AttemptReflectionModalProps> = ({
  attempt,
  problem,
  onClose,
  onSubmit,
  isSubmitting,
}) => {
  // Current elapsed wall-clock seconds from startedAt
  const currentElapsedSeconds = Math.max(
    0,
    Math.floor((Date.now() - new Date(attempt.startedAt).getTime()) / 1000)
  );

  // Form State
  const [outcome, setOutcome] = useState<SubmissionOutcome>('accepted');
  const [confidenceRating, setConfidenceRating] = useState<number | null>(null);
  const [perceivedDifficultyRating, setPerceivedDifficultyRating] = useState<number | null>(null);
  const [aiAssistanceLevel, setAiAssistanceLevel] = useState<AIAssistanceLevel>('none');
  const [aiAssistanceNotes, setAiAssistanceNotes] = useState<string>('');
  const [studentNotes, setStudentNotes] = useState<string>('');

  // Failed submissions: explicit 0 vs unknown vs count
  const [failedSubmissionsType, setFailedSubmissionsType] = useState<'first_try' | 'multiple' | 'unknown'>('first_try');
  const [failedSubmissionsCount, setFailedSubmissionsCount] = useState<number>(1);

  // Active time in minutes
  const [hasActiveTime, setHasActiveTime] = useState<boolean>(false);
  const [activeTimeMinutes, setActiveTimeMinutes] = useState<number>(
    Math.max(1, Math.ceil(currentElapsedSeconds / 60))
  );

  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    // Calculate active time seconds if provided
    let activeSeconds: number | null = null;
    if (hasActiveTime) {
      activeSeconds = Math.max(0, Math.floor(activeTimeMinutes * 60));
      if (activeSeconds > currentElapsedSeconds) {
        setValidationError(
          `Reported active time (${activeTimeMinutes} mins) cannot exceed total elapsed wall-clock time (${formatElapsedSeconds(
            currentElapsedSeconds
          )}).`
        );
        return;
      }
    }

    // Determine failed submissions value
    let failedSubs: number | null = null;
    if (failedSubmissionsType === 'first_try') {
      failedSubs = 0;
    } else if (failedSubmissionsType === 'multiple') {
      failedSubs = Math.max(1, failedSubmissionsCount);
    } else {
      failedSubs = null; // Strictly unknown/unreported
    }

    const payload: AttemptUpdatePayload = {
      status: 'completed',
      outcome,
      elapsedTimeSeconds: currentElapsedSeconds,
      activeTimeSeconds: activeSeconds !== null ? activeSeconds : undefined,
      failedSubmissions: failedSubs !== null ? failedSubs : undefined,
      confidenceRating: confidenceRating !== null ? confidenceRating : undefined,
      perceivedDifficultyRating: perceivedDifficultyRating !== null ? perceivedDifficultyRating : undefined,
      aiAssistanceLevel,
      aiAssistanceNotes: aiAssistanceNotes.trim() ? aiAssistanceNotes.trim() : undefined,
      studentNotes: studentNotes.trim() ? studentNotes.trim() : undefined,
    };

    try {
      await onSubmit(payload);
    } catch (err: unknown) {
      if (err instanceof Error) {
        setValidationError(err.message);
      } else {
        setValidationError('Failed to record attempt. Please try again.');
      }
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reflection-modal-title"
      data-testid="attempt-reflection-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in"
    >
      <div className="relative w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl border border-[#c0a77e]/45 bg-gradient-to-b from-[#281a13]/85 via-[#141719] to-[#121517] p-6 md:p-8 shadow-amber-xl text-[#f0ece2]">
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          disabled={isSubmitting}
          aria-label="Close dialog"
          className="absolute top-5 right-5 p-2 rounded-lg text-[#9b9e9b] hover:text-[#f0ece2] hover:bg-white/5 transition-colors cursor-pointer"
        >
          <X size={18} />
        </button>

        {/* Header */}
        <div className="mb-6 space-y-1">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-[#c0a77e]/15 text-[#c0a77e] border border-[#c0a77e]/30">
              Session Complete
            </span>
            <span className="text-xs font-mono text-[#9b9e9b]">
              Elapsed Time: {formatElapsedSeconds(currentElapsedSeconds)}
            </span>
          </div>

          <h2 id="reflection-modal-title" className="text-2xl font-serif text-[#f0ece2]">
            Record Outcome & Cognitive Evidence
          </h2>
          <p className="text-xs text-[#9b9e9b]">
            Practiced problem:{' '}
            <strong className="text-[#f0ece2] font-semibold">
              {problem?.title || attempt.problemId}
            </strong>
          </p>
        </div>

        {validationError && (
          <div
            role="alert"
            className="mb-6 p-3.5 rounded-xl border border-rose-500/20 bg-rose-500/10 text-xs text-rose-300 flex items-start gap-2.5"
          >
            <AlertCircle size={16} className="text-rose-400 shrink-0 mt-0.5" />
            <div>
              <strong className="font-semibold block">Validation Error</strong>
              {validationError}
            </div>
          </div>
        )}

        <form noValidate onSubmit={handleSubmit} className="space-y-6">
          {/* Section 1: Submission Outcome */}
          <div className="space-y-2.5">
            <label className="text-xs font-mono uppercase tracking-wider text-[#c0a77e] block">
              1. Platform Submission Outcome *
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {OUTCOME_OPTIONS.map((opt) => (
                <label
                  key={opt.value}
                  className={`p-3 rounded-xl border cursor-pointer transition-all flex flex-col justify-between ${
                    outcome === opt.value
                      ? 'border-[#c0a77e] bg-[#c0a77e]/10 text-[#f0ece2]'
                      : 'border-white/5 bg-white/[0.02] text-[#9b9e9b] hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-medium text-[#f0ece2]">{opt.label}</span>
                    <input
                      type="radio"
                      name="submissionOutcome"
                      value={opt.value}
                      checked={outcome === opt.value}
                      onChange={() => setOutcome(opt.value)}
                      className="text-[#c0a77e] focus:ring-[#c0a77e]"
                    />
                  </div>
                  <span className="text-[11px] text-[#6d726e]">{opt.desc}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Section 2: Rejected Submissions Count */}
          <div className="space-y-2 p-4 rounded-xl bg-white/[0.02] border border-white/5">
            <label className="text-xs font-mono uppercase tracking-wider text-[#c0a77e] block">
              2. Rejected Submissions Prior to Outcome
            </label>
            <p className="text-[11px] text-[#9b9e9b] mb-2">
              Distinguishes between first-try solutions, iterative submissions, and unrecorded counts.
            </p>
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-xs text-[#f0ece2] cursor-pointer">
                <input
                  type="radio"
                  name="failedSubsType"
                  checked={failedSubmissionsType === 'first_try'}
                  onChange={() => setFailedSubmissionsType('first_try')}
                />
                <span>0 rejected submissions (accepted on first attempt)</span>
              </label>

              <label className="flex items-center gap-2 text-xs text-[#f0ece2] cursor-pointer">
                <input
                  type="radio"
                  name="failedSubsType"
                  checked={failedSubmissionsType === 'multiple'}
                  onChange={() => setFailedSubmissionsType('multiple')}
                />
                <span>Had rejected attempts before final outcome:</span>
                {failedSubmissionsType === 'multiple' && (
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={failedSubmissionsCount}
                    onChange={(e) => setFailedSubmissionsCount(Number(e.target.value))}
                    aria-label="Count of failed submissions"
                    className="w-16 bg-[#0a0c0d] border border-white/20 rounded px-2 py-0.5 text-xs text-[#f0ece2] font-mono text-center"
                  />
                )}
              </label>

              <label className="flex items-center gap-2 text-xs text-[#9b9e9b] cursor-pointer">
                <input
                  type="radio"
                  name="failedSubsType"
                  checked={failedSubmissionsType === 'unknown'}
                  onChange={() => setFailedSubmissionsType('unknown')}
                />
                <span>Unrecorded / I don't recall count</span>
              </label>
            </div>
          </div>

          {/* Section 3: Subjective Ratings (Likert 1-5) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Confidence */}
            <div className="p-4 rounded-xl bg-white/[0.02] border border-white/5 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-mono uppercase tracking-wider text-[#c0a77e]">
                  Confidence (1–5)
                </label>
                {confidenceRating !== null && (
                  <button
                    type="button"
                    onClick={() => setConfidenceRating(null)}
                    className="text-[10px] text-[#6d726e] hover:text-[#9b9e9b]"
                  >
                    Clear
                  </button>
                )}
              </div>
              <p className="text-[11px] text-[#6d726e]">Subjective grasp of solution:</p>
              <div className="flex items-center justify-between gap-1.5 pt-1">
                {[1, 2, 3, 4, 5].map((lvl) => (
                  <button
                    key={`conf-${lvl}`}
                    type="button"
                    onClick={() => setConfidenceRating(lvl)}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-mono border transition-all ${
                      confidenceRating === lvl
                        ? 'border-[#c0a77e] bg-[#c0a77e] text-[#0a0c0d] font-bold'
                        : 'border-white/10 bg-white/5 text-[#9b9e9b] hover:border-white/30'
                    }`}
                    aria-label={`Confidence level ${lvl}`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
              <div className="flex justify-between text-[10px] font-mono text-[#6d726e]">
                <span>1: Guess</span>
                <span>3: Moderate</span>
                <span>5: Mastered</span>
              </div>
            </div>

            {/* Perceived Difficulty */}
            <div className="p-4 rounded-xl bg-white/[0.02] border border-white/5 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-mono uppercase tracking-wider text-[#c0a77e]">
                  Perceived Difficulty (1–5)
                </label>
                {perceivedDifficultyRating !== null && (
                  <button
                    type="button"
                    onClick={() => setPerceivedDifficultyRating(null)}
                    className="text-[10px] text-[#6d726e] hover:text-[#9b9e9b]"
                  >
                    Clear
                  </button>
                )}
              </div>
              <p className="text-[11px] text-[#6d726e]">How challenging was this problem?</p>
              <div className="flex items-center justify-between gap-1.5 pt-1">
                {[1, 2, 3, 4, 5].map((lvl) => (
                  <button
                    key={`diff-${lvl}`}
                    type="button"
                    onClick={() => setPerceivedDifficultyRating(lvl)}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-mono border transition-all ${
                      perceivedDifficultyRating === lvl
                        ? 'border-[#c0a77e] bg-[#c0a77e] text-[#0a0c0d] font-bold'
                        : 'border-white/10 bg-white/5 text-[#9b9e9b] hover:border-white/30'
                    }`}
                    aria-label={`Difficulty level ${lvl}`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
              <div className="flex justify-between text-[10px] font-mono text-[#6d726e]">
                <span>1: Trivial</span>
                <span>3: Moderate</span>
                <span>5: Extreme</span>
              </div>
            </div>
          </div>

          {/* Section 4: AI Assistance Tier */}
          <div className="space-y-2 p-4 rounded-xl bg-white/[0.02] border border-white/5">
            <div className="flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-[#c0a77e]">
              <Sparkles size={13} />
              <span>AI Assistance Level</span>
            </div>
            <p className="text-[11px] text-[#6d726e]">
              Captured transparently for metacognitive learning analytics. Never used to penalize or grade.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              {AI_LEVEL_OPTIONS.map((opt) => (
                <label
                  key={opt.value}
                  className={`p-2.5 rounded-lg border text-xs cursor-pointer flex flex-col justify-between transition-colors ${
                    aiAssistanceLevel === opt.value
                      ? 'border-[#c0a77e]/80 bg-[#c0a77e]/10 text-[#f0ece2]'
                      : 'border-white/5 bg-white/[0.01] text-[#9b9e9b] hover:border-white/15'
                  }`}
                >
                  <div className="flex items-center justify-between mb-0.5">
                    <span className="font-medium text-[#f0ece2]">{opt.label}</span>
                    <input
                      type="radio"
                      name="aiLevel"
                      value={opt.value}
                      checked={aiAssistanceLevel === opt.value}
                      onChange={() => setAiAssistanceLevel(opt.value)}
                      className="text-[#c0a77e]"
                    />
                  </div>
                  <span className="text-[10px] text-[#6d726e]">{opt.desc}</span>
                </label>
              ))}
            </div>

            {aiAssistanceLevel !== 'none' && (
              <div className="pt-2">
                <input
                  type="text"
                  maxLength={500}
                  placeholder="Optional prompt or hint summary (max 500 chars)..."
                  value={aiAssistanceNotes}
                  onChange={(e) => setAiAssistanceNotes(e.target.value)}
                  className="w-full bg-[#0a0c0d] border border-white/10 rounded-lg px-3 py-1.5 text-xs text-[#f0ece2] placeholder-[#6d726e] focus:border-[#c0a77e] focus:outline-none"
                />
              </div>
            )}
          </div>

          {/* Section 5: Active Solving Time */}
          <div className="p-4 rounded-xl bg-white/[0.02] border border-white/5 space-y-2">
            <label className="flex items-center gap-2 text-xs text-[#f0ece2] cursor-pointer">
              <input
                type="checkbox"
                checked={hasActiveTime}
                onChange={(e) => setHasActiveTime(e.target.checked)}
                className="text-[#c0a77e]"
              />
              <span className="font-medium">
                Specify focused active thinking time (excluding pauses/distractions)
              </span>
            </label>

            {hasActiveTime && (
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, Math.ceil(currentElapsedSeconds / 60))}
                  value={activeTimeMinutes}
                  onChange={(e) => setActiveTimeMinutes(Number(e.target.value))}
                  aria-label="Active solving time in minutes"
                  className="w-20 bg-[#0a0c0d] border border-white/20 rounded-lg px-2.5 py-1 text-xs text-[#f0ece2] font-mono text-center"
                />
                <span className="text-xs text-[#9b9e9b]">
                  minutes (must be &le; {Math.ceil(currentElapsedSeconds / 60)} mins total wall-clock elapsed)
                </span>
              </div>
            )}
          </div>

          {/* Section 6: Student Reflection Notes */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-[#9b9e9b]">
              <label htmlFor="student-notes" className="font-mono uppercase tracking-wider text-[#c0a77e]">
                Student Takeaways & Cognitive Notes
              </label>
              <span className="font-mono text-[10px] text-[#6d726e]">
                {studentNotes.length} / 1000
              </span>
            </div>
            <textarea
              id="student-notes"
              rows={3}
              maxLength={1000}
              placeholder="What core concept, edge case, or pattern did you discover? (e.g. Invariant with 2 pointers required sorted array)"
              value={studentNotes}
              onChange={(e) => setStudentNotes(e.target.value)}
              className="w-full bg-[#0a0c0d] border border-white/10 rounded-xl p-3 text-xs text-[#f0ece2] placeholder-[#6d726e] shadow-amber-inset focus:border-[#c0a77e] focus:ring-1 focus:ring-[#c66a27]/30 focus:outline-none resize-none leading-relaxed transition-all"
            />
          </div>

          {/* Pedagogical disclaimer note */}
          <div className="p-3 rounded-lg bg-[#c0a77e]/5 border border-[#c0a77e]/20 flex items-center gap-2 text-[11px] text-[#9b9e9b]">
            <Info size={14} className="text-[#c0a77e] shrink-0" />
            <span>
              Thought Trace operates entirely on student-reported behavioral evidence. We never test your external account or execute code.
            </span>
          </div>

          {/* Form Actions */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/10">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 rounded-xl text-xs text-[#9b9e9b] hover:text-[#f0ece2] hover:bg-white/5 transition-colors cursor-pointer"
            >
              Cancel & Continue Working
            </button>
            <VenomButton
              type="submit"
              disabled={isSubmitting}
              data-testid="submit-reflection-button"
              label={isSubmitting ? 'Saving Attempt...' : 'Record & Complete Attempt'}
              size={42}
              stageHeight={56}
              stageWidth={240}
            >
              {isSubmitting ? (
                <>
                  <RefreshCw size={13} className="animate-spin" />
                  <span>Saving Attempt...</span>
                </>
              ) : (
                <>
                  <CheckCircle size={14} />
                  <span>Record & Complete Attempt</span>
                </>
              )}
            </VenomButton>
          </div>
        </form>
      </div>
    </div>
  );
};

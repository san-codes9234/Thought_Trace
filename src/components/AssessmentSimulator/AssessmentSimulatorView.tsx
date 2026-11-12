import React, { useState, useEffect, useRef } from 'react';
import {
  Clock,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ExternalLink,
  ShieldCheck,
  RefreshCw,
  HelpCircle,
  BookOpen,
} from 'lucide-react';
import { apiClient, ApiError } from '../../lib/apiClient';
import type {
  AssessmentResponse,
  AssessmentFormatPreset,
  AssessmentProblemSubmission,
  AssessmentSummary,
} from '../../types/assessment';
import type { SubmissionOutcome, AIAssistanceLevel } from '../../types/attempt';
import type { CompanyAssessmentProfile } from '../../types/company';
import { SEED_PROBLEMS } from '../../data/problems';
import { AssessmentCountdownTimer } from './AssessmentCountdownTimer';
import { AssessmentHistoryTable } from './AssessmentHistoryTable';

interface AssessmentSimulatorViewProps {
  onSessionCompleted?: () => void;
  onNavigateToPractice?: () => void;
  onNavigateToSkill?: (skillId: string) => void;
}

export const AssessmentSimulatorView: React.FC<AssessmentSimulatorViewProps> = ({
  onSessionCompleted,
  onNavigateToPractice,
  onNavigateToSkill,
}) => {
  // Session lifecycle state
  const [activeAssessment, setActiveAssessment] = useState<AssessmentResponse | null>(null);
  const [viewingAssessment, setViewingAssessment] = useState<AssessmentResponse | null>(null);
  const [history, setHistory] = useState<AssessmentResponse[]>([]);
  const [companies, setCompanies] = useState<CompanyAssessmentProfile[]>([]);

  // Loading & error states
  const [isLoadingHistory, setIsLoadingHistory] = useState<boolean>(true);
  const [isStarting, setIsStarting] = useState<boolean>(false);
  const [isSubmittingProblem, setIsSubmittingProblem] = useState<boolean>(false);
  const [isCompleting, setIsCompleting] = useState<boolean>(false);
  const [isAbandoning, setIsAbandoning] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Setup form state
  const [selectedPreset, setSelectedPreset] = useState<AssessmentFormatPreset>('standard_oa');
  const [customDuration, setCustomDuration] = useState<number>(60);
  const [customProblemCount, setCustomProblemCount] = useState<number>(2);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>('');
  const [assessmentTitle, setAssessmentTitle] = useState<string>('');

  // Live session navigation & submission form state
  const [currentProblemIdx, setCurrentProblemIdx] = useState<number>(0);
  const [problemOutcome, setProblemOutcome] = useState<SubmissionOutcome>('accepted');
  const [problemConfidence, setProblemConfidence] = useState<number>(4);
  const [problemAiLevel, setProblemAiLevel] = useState<AIAssistanceLevel>('none');
  const [problemFailedSubmissions, setProblemFailedSubmissions] = useState<number>(0);
  const [problemNotes, setProblemNotes] = useState<string>('');
  const [problemStopwatchSeconds, setProblemStopwatchSeconds] = useState<number>(0);

  // Confirmation modals
  const [showConfirmFinish, setShowConfirmFinish] = useState<boolean>(false);
  const [showConfirmAbandon, setShowConfirmAbandon] = useState<boolean>(false);

  // Stopwatch timer for active problem
  const stopwatchIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Load initial data: active assessment, history, company profiles
  useEffect(() => {
    let isMounted = true;

    async function loadInitialData() {
      setIsLoadingHistory(true);

      // 1. Recover active assessment
      try {
        const active = await apiClient.getActiveAssessment();
        if (isMounted) {
          setActiveAssessment(active);
        }
      } catch {
        // 404 is normal when no assessment is active
        if (isMounted) setActiveAssessment(null);
      }

      // 2. Fetch past assessments history
      try {
        const histResp = await apiClient.listAssessments({ limit: 20 });
        if (isMounted) {
          setHistory(histResp.items);
        }
      } catch {
        // Non-blocking
      } finally {
        if (isMounted) setIsLoadingHistory(false);
      }

      // 3. Fetch company profiles for targeting
      try {
        const compResp = await apiClient.getCompanies();
        if (isMounted) {
          setCompanies(compResp.items);
        }
      } catch {
        // Non-blocking
      }
    }

    loadInitialData();

    return () => {
      isMounted = false;
    };
  }, []);

  // Run stopwatch when in live assessment
  useEffect(() => {
    if (activeAssessment && activeAssessment.status === 'in_progress') {
      stopwatchIntervalRef.current = setInterval(() => {
        setProblemStopwatchSeconds((prev) => prev + 1);
      }, 1000);
    } else {
      if (stopwatchIntervalRef.current) {
        clearInterval(stopwatchIntervalRef.current);
      }
    }

    return () => {
      if (stopwatchIntervalRef.current) {
        clearInterval(stopwatchIntervalRef.current);
      }
    };
  }, [activeAssessment, currentProblemIdx]);

  // Reset problem form state when switching problem
  useEffect(() => {
    setProblemStopwatchSeconds(0);
    setProblemOutcome('accepted');
    setProblemConfidence(4);
    setProblemAiLevel('none');
    setProblemFailedSubmissions(0);
    setProblemNotes('');
  }, [currentProblemIdx]);

  // Handle Starting a New Assessment
  const handleStartAssessment = async () => {
    setErrorMessage(null);
    setIsStarting(true);

    try {
      let durationMinutes = 60;
      let problemCount = 2;

      if (selectedPreset === 'quick_diagnostic') {
        durationMinutes = 30;
        problemCount = 1;
      } else if (selectedPreset === 'standard_oa') {
        durationMinutes = 60;
        problemCount = 2;
      } else if (selectedPreset === 'comprehensive') {
        durationMinutes = 90;
        problemCount = 3;
      } else if (selectedPreset === 'custom') {
        durationMinutes = customDuration;
        problemCount = customProblemCount;
      }

      const defaultTitle =
        assessmentTitle.trim() ||
        (selectedCompanyId
          ? `${companies.find((c) => c.id === selectedCompanyId)?.displayName || 'Company'} Simulation`
          : `${selectedPreset.replace('_', ' ').toUpperCase()} Simulation`);

      const newAssessment = await apiClient.startAssessment({
        title: defaultTitle,
        preset: selectedPreset,
        durationMinutes,
        problemCount,
        targetCompanyId: selectedCompanyId || undefined,
      });

      setActiveAssessment(newAssessment);
      setViewingAssessment(null);
      setCurrentProblemIdx(0);
      setSuccessMessage('Timed assessment launched! Good luck, solve independently.');
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.detail || err.title);
      } else {
        setErrorMessage('Failed to start assessment session. Please try again.');
      }
    } finally {
      setIsStarting(false);
    }
  };

  // Handle Submitting Reflection for Current Problem
  const handleSubmitProblem = async () => {
    if (!activeAssessment) return;
    const currentProblem = activeAssessment.problemSelections[currentProblemIdx];
    if (!currentProblem) return;

    setErrorMessage(null);
    setIsSubmittingProblem(true);

    try {
      const submission: AssessmentProblemSubmission = {
        problemId: currentProblem.problemId,
        outcome: problemOutcome,
        activeTimeSeconds: Math.max(60, problemStopwatchSeconds),
        confidenceRating: problemConfidence,
        aiAssistanceLevel: problemAiLevel,
        failedSubmissions: problemFailedSubmissions,
        studentNotes: problemNotes.trim() || undefined,
      };

      const updated = await apiClient.submitAssessmentProblem(activeAssessment.id, submission);
      setActiveAssessment(updated);
      setSuccessMessage(`Problem "${currentProblem.problemTitle}" attempt recorded!`);

      // Automatically move to next problem if available
      if (currentProblemIdx < activeAssessment.problemSelections.length - 1) {
        setCurrentProblemIdx((prev) => prev + 1);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.detail || err.title);
      } else {
        setErrorMessage('Failed to submit problem attempt.');
      }
    } finally {
      setIsSubmittingProblem(false);
    }
  };

  // Handle Completing the Assessment Session
  const handleCompleteAssessment = async () => {
    if (!activeAssessment) return;

    setErrorMessage(null);
    setIsCompleting(true);
    setShowConfirmFinish(false);

    try {
      const completed = await apiClient.completeAssessment(activeAssessment.id);
      setActiveAssessment(null);
      setViewingAssessment(completed);
      setSuccessMessage('Assessment finalized! Objective performance summary generated.');

      // Refresh history
      const histResp = await apiClient.listAssessments({ limit: 20 });
      setHistory(histResp.items);

      if (onSessionCompleted) {
        onSessionCompleted();
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.detail || err.title);
      } else {
        setErrorMessage('Failed to complete assessment.');
      }
    } finally {
      setIsCompleting(false);
    }
  };

  // Handle Abandoning the Assessment Session
  const handleAbandonAssessment = async () => {
    if (!activeAssessment) return;

    setErrorMessage(null);
    setIsAbandoning(true);
    setShowConfirmAbandon(false);

    try {
      await apiClient.abandonAssessment(activeAssessment.id);
      setActiveAssessment(null);
      setSuccessMessage('Assessment session abandoned.');

      // Refresh history
      const histResp = await apiClient.listAssessments({ limit: 20 });
      setHistory(histResp.items);

      if (onSessionCompleted) {
        onSessionCompleted();
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.detail || err.title);
      } else {
        setErrorMessage('Failed to abandon assessment.');
      }
    } finally {
      setIsAbandoning(false);
    }
  };

  // Utility to lookup external problem info
  const getProblemExternalInfo = (problemId: string) => {
    const seed = SEED_PROBLEMS.find((p) => p.id === problemId);
    if (seed) {
      return {
        externalUrl: seed.externalUrl,
        summary: seed.summary,
      };
    }
    return {
      externalUrl: `https://leetcode.com/problemset/all/?search=${encodeURIComponent(problemId)}`,
      summary: 'Solve the problem independently in your preferred coding environment.',
    };
  };

  const formatSeconds = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const remaining = sec % 60;
    return `${mins.toString().padStart(2, '0')}:${remaining.toString().padStart(2, '0')}`;
  };

  // ==========================================================================
  // RENDER STATE C: DEBRIEF & SUMMARY VIEW
  // ==========================================================================
  if (viewingAssessment && viewingAssessment.summary) {
    const summary: AssessmentSummary = viewingAssessment.summary;

    return (
      <div data-testid="assessment-debrief-view" className="space-y-6 animate-fade-in">
        {/* Debrief Header */}
        <div className="p-6 rounded-2xl border border-[#c0a77e]/30 bg-gradient-to-br from-[#121517] via-[#1a1e22] to-[#121517] shadow-xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-[#c0a77e]/5 rounded-full blur-3xl pointer-events-none" />

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold tracking-wider uppercase bg-[#c0a77e]/20 text-[#c0a77e] border border-[#c0a77e]/30">
                  Simulation Debrief
                </span>
                <span className="text-xs text-[#9b9e9b] font-mono">
                  {viewingAssessment.preset || 'Timed Assessment'}
                </span>
              </div>
              <h2 className="text-2xl font-serif italic text-[#f0ece2]">
                {viewingAssessment.title}
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="back-to-setup-btn"
                onClick={() => setViewingAssessment(null)}
                className="px-4 py-2 rounded-xl text-xs font-medium border border-white/10 hover:border-white/20 bg-white/5 hover:bg-white/10 text-[#f0ece2] transition-all cursor-pointer"
              >
                Start New Assessment
              </button>
              {onNavigateToPractice && (
                <button
                  type="button"
                  data-testid="return-to-practice-btn"
                  onClick={onNavigateToPractice}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#c0a77e] hover:bg-[#d4af37] text-[#0a0c0d] transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <BookOpen size={14} />
                  <span>Practice Catalog</span>
                </button>
              )}
            </div>
          </div>

          {/* Observable Evidence Statement Box */}
          <div className="p-4 rounded-xl border border-white/10 bg-black/30 backdrop-blur-sm space-y-2">
            <div className="flex items-center gap-2 text-xs font-mono font-semibold text-[#c0a77e]">
              <ShieldCheck size={16} />
              <span>Observable Performance Evidence</span>
            </div>
            <p className="text-xs md:text-sm text-[#f0ece2] leading-relaxed">
              {summary.evidenceStatement}
            </p>
            <div className="flex items-center gap-1.5 text-[11px] text-[#9b9e9b]">
              <HelpCircle size={12} className="shrink-0" />
              <span>
                Thought Trace evaluates actual observable performance without fabricating speculative pass probabilities or hiring guarantees.
              </span>
            </div>
          </div>
        </div>

        {/* 4 Objective Metrics Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl border border-white/10 bg-[#121517] space-y-1">
            <span className="text-[10px] font-mono uppercase tracking-wider text-[#9b9e9b]">
              Completion & Accuracy
            </span>
            <div className="text-xl md:text-2xl font-mono font-bold text-emerald-400">
              {summary.acceptedCount} / {summary.totalProblems}
            </div>
            <p className="text-[11px] text-[#9b9e9b]">
              {Math.round((summary.acceptedCount / summary.totalProblems) * 100)}% problems accepted
            </p>
          </div>

          <div className="p-4 rounded-xl border border-white/10 bg-[#121517] space-y-1">
            <span className="text-[10px] font-mono uppercase tracking-wider text-[#9b9e9b]">
              Total Active Time
            </span>
            <div className="text-xl md:text-2xl font-mono font-bold text-[#f0ece2]">
              {Math.floor(summary.totalTimeSpentSeconds / 60)}m {summary.totalTimeSpentSeconds % 60}s
            </div>
            <p className="text-[11px] text-[#9b9e9b]">
              Avg {Math.round(summary.averageTimePerProblemSeconds / 60)}m / problem
            </p>
          </div>

          <div className="p-4 rounded-xl border border-white/10 bg-[#121517] space-y-1">
            <span className="text-[10px] font-mono uppercase tracking-wider text-[#9b9e9b]">
              Independent Solving
            </span>
            <div className="text-xl md:text-2xl font-mono font-bold text-amber-400">
              {summary.independentCount} unassisted
            </div>
            <p className="text-[11px] text-[#9b9e9b]">
              {summary.aiAssistedCount} used AI assistance
            </p>
          </div>

          <div className="p-4 rounded-xl border border-white/10 bg-[#121517] space-y-1">
            <span className="text-[10px] font-mono uppercase tracking-wider text-[#9b9e9b]">
              Pacing Status
            </span>
            <div className="text-xl md:text-2xl font-mono font-bold text-[#f0ece2]">
              {summary.isTimeExpired ? 'Expired' : 'Within Time'}
            </div>
            <p className="text-[11px] text-[#9b9e9b]">
              {summary.isTimeExpired ? 'Session hit time limit' : 'Finished before deadline'}
            </p>
          </div>
        </div>

        {/* Detailed Breakdowns: Difficulty & Knowledge Components */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Difficulty Breakdown */}
          <div className="p-5 rounded-2xl border border-white/10 bg-[#121517] space-y-4">
            <h3 className="text-sm font-semibold text-[#f0ece2] flex items-center justify-between">
              <span>Difficulty Distribution</span>
              <span className="text-[11px] font-mono text-[#9b9e9b]">Attempted vs Accepted</span>
            </h3>

            <div className="space-y-3">
              {Object.entries(summary.difficultyBreakdown).map(([diff, stats]) => {
                const total = stats.total || 0;
                const accepted = stats.accepted || 0;
                const percent = total > 0 ? (accepted / total) * 100 : 0;

                let badgeColor = 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20';
                if (diff === 'medium') badgeColor = 'text-amber-400 bg-amber-500/10 border-amber-500/20';
                if (diff === 'hard') badgeColor = 'text-rose-400 bg-rose-500/10 border-rose-500/20';

                return (
                  <div key={diff} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase font-semibold border ${badgeColor}`}>
                        {diff}
                      </span>
                      <span className="font-mono text-[#f0ece2]">
                        {accepted} / {total} accepted
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-black/40 rounded-full overflow-hidden border border-white/5">
                      <div
                        className="h-full bg-[#c0a77e] transition-all duration-500"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Skill Performance & Weak Skill Identification */}
          <div className="p-5 rounded-2xl border border-white/10 bg-[#121517] space-y-4">
            <h3 className="text-sm font-semibold text-[#f0ece2] flex items-center justify-between">
              <span>Skill Mastery Impact</span>
              <span className="text-[11px] font-mono text-[#9b9e9b]">BKT Updated</span>
            </h3>

            <div className="space-y-3">
              {summary.skillBreakdown.map((item) => (
                <div
                  key={item.skillId}
                  className="p-3 rounded-xl border border-white/5 bg-white/[0.02] flex items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-[#f0ece2]">{item.skillName}</span>
                      {item.requiresRemediation ? (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold bg-rose-500/20 text-rose-300 border border-rose-500/30">
                          Follow-up Required
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                          Demonstrated
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#9b9e9b] font-mono">
                      {item.acceptedProblems} / {item.totalProblems} accepted &bull; {item.unassistedProblems} unassisted
                    </div>
                  </div>

                  {item.requiresRemediation && onNavigateToSkill && (
                    <button
                      type="button"
                      data-testid={`practice-skill-${item.skillId}`}
                      onClick={() => onNavigateToSkill(item.skillId)}
                      className="px-2.5 py-1 rounded-lg text-xs font-medium border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-200 transition-all cursor-pointer flex items-center gap-1 shrink-0"
                    >
                      <span>Practice</span>
                      <ArrowRight size={12} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Problems Reviewed in this Assessment */}
        <div className="p-5 rounded-2xl border border-white/10 bg-[#121517] space-y-4">
          <h3 className="text-sm font-semibold text-[#f0ece2]">Problems Included in Simulation</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {viewingAssessment.problemSelections.map((sel, idx) => (
              <div
                key={sel.problemId}
                className="p-4 rounded-xl border border-white/5 bg-white/[0.02] space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-[#c0a77e]">Problem {idx + 1}</span>
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-mono uppercase bg-white/5 border border-white/10 text-[#f0ece2]">
                    {sel.difficulty}
                  </span>
                </div>
                <div className="text-sm font-semibold text-[#f0ece2]">{sel.problemTitle}</div>
                <div className="text-xs text-[#9b9e9b] leading-relaxed">{sel.selectionReason}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ==========================================================================
  // RENDER STATE B: LIVE ASSESSMENT SESSION VIEW
  // ==========================================================================
  if (activeAssessment && activeAssessment.status === 'in_progress') {
    const currentProblemSelection = activeAssessment.problemSelections[currentProblemIdx];
    const externalInfo = currentProblemSelection
      ? getProblemExternalInfo(currentProblemSelection.problemId)
      : null;
    const isCurrentSubmitted =
      currentProblemSelection &&
      activeAssessment.submittedProblemIds.includes(currentProblemSelection.problemId);

    return (
      <div data-testid="live-assessment-view" className="space-y-6 animate-fade-in">
        {/* Top Control Bar: Title, Live Countdown Timer, Finish/Abandon */}
        <div className="p-5 rounded-2xl border border-white/10 bg-[#121517] shadow-xl space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase font-semibold bg-[#c0a77e]/20 text-[#c0a77e] border border-[#c0a77e]/30">
                  Live Simulation
                </span>
                <span className="text-xs text-[#9b9e9b] font-mono">
                  {activeAssessment.submittedProblemIds.length} / {activeAssessment.problemSelections.length} Submitted
                </span>
              </div>
              <h2 className="text-xl font-serif italic text-[#f0ece2]">
                {activeAssessment.title}
              </h2>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                data-testid="abandon-assessment-btn"
                onClick={() => setShowConfirmAbandon(true)}
                disabled={isAbandoning || isCompleting}
                className="px-3 py-2 rounded-xl text-xs font-medium border border-rose-500/20 hover:border-rose-500/40 bg-rose-500/5 hover:bg-rose-500/10 text-rose-300 transition-all cursor-pointer"
              >
                Abandon
              </button>

              <button
                type="button"
                data-testid="finish-assessment-btn"
                onClick={() => setShowConfirmFinish(true)}
                disabled={isAbandoning || isCompleting}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#c0a77e] hover:bg-[#d4af37] text-[#0a0c0d] transition-all cursor-pointer shadow-md flex items-center gap-1.5"
              >
                <CheckCircle2 size={14} />
                <span>Finish &amp; Debrief</span>
              </button>
            </div>
          </div>

          {/* Countdown Timer Component */}
          <AssessmentCountdownTimer
            expiresAt={activeAssessment.expiresAt}
            totalDurationMinutes={activeAssessment.durationMinutes}
            status={activeAssessment.status}
            onExpire={() => {
              setErrorMessage('Time has expired for this assessment. Please submit and finish.');
            }}
          />
        </div>

        {/* Global Notifications */}
        {errorMessage && (
          <div
            role="alert"
            className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs text-rose-300 flex items-center justify-between gap-3 animate-fade-in"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle size={16} className="text-rose-400 shrink-0" />
              <span>{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="text-xs text-rose-400 hover:text-rose-200 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {successMessage && (
          <div
            role="status"
            className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs text-emerald-300 flex items-center justify-between gap-3 animate-fade-in"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
              <span>{successMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setSuccessMessage(null)}
              className="text-xs text-emerald-400 hover:text-emerald-200 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Problem Navigation Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto scrollbar-none pb-1">
          {activeAssessment.problemSelections.map((sel, idx) => {
            const isSelected = idx === currentProblemIdx;
            const isDone = activeAssessment.submittedProblemIds.includes(sel.problemId);

            return (
              <button
                key={sel.problemId}
                type="button"
                data-testid={`problem-tab-${idx}`}
                onClick={() => setCurrentProblemIdx(idx)}
                className={`flex items-center gap-2.5 px-4 py-2.5 rounded-xl text-xs font-medium border transition-all whitespace-nowrap cursor-pointer ${
                  isSelected
                    ? 'border-[#c0a77e] bg-[#c0a77e]/10 text-[#f0ece2] shadow-sm'
                    : 'border-white/10 bg-[#121517] hover:bg-white/5 text-[#9b9e9b] hover:text-[#f0ece2]'
                }`}
              >
                <span className="font-mono text-[11px] font-semibold">Problem {idx + 1}</span>
                <span className="text-xs">{sel.problemTitle}</span>
                {isDone ? (
                  <CheckCircle2 size={14} className="text-emerald-400" />
                ) : (
                  <Clock size={14} className="text-[#9b9e9b]" />
                )}
              </button>
            );
          })}
        </div>

        {/* Current Problem Solving Area */}
        {currentProblemSelection && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left 7 Cols: Problem Details & Instructions */}
            <div className="lg:col-span-7 space-y-4">
              <div className="p-6 rounded-2xl border border-white/10 bg-[#121517] space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-white/5 border border-white/10 text-[#f0ece2]">
                      {currentProblemSelection.difficulty}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono text-[#c0a77e] bg-[#c0a77e]/10 border border-[#c0a77e]/20">
                      {currentProblemSelection.primarySkillName}
                    </span>
                  </div>

                  {externalInfo?.externalUrl && (
                    <a
                      href={externalInfo.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-testid="external-problem-link"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 hover:border-[#c0a77e]/40 bg-white/5 hover:bg-[#c0a77e]/10 text-xs text-[#f0ece2] hover:text-[#c0a77e] transition-all cursor-pointer"
                    >
                      <span>Open on LeetCode</span>
                      <ExternalLink size={12} />
                    </a>
                  )}
                </div>

                <div>
                  <h3 className="text-xl font-serif italic text-[#f0ece2] mb-1">
                    {currentProblemSelection.problemTitle}
                  </h3>
                  <p className="text-xs text-[#9b9e9b]">
                    Problem ID: <span className="font-mono">{currentProblemSelection.problemId}</span>
                  </p>
                </div>

                {/* Selection Rationale */}
                <div className="p-3.5 rounded-xl border border-white/5 bg-white/[0.02] space-y-1">
                  <span className="text-[10px] font-mono text-[#c0a77e] uppercase tracking-wider block">
                    Diagnostic Selection Rationale
                  </span>
                  <p className="text-xs text-[#f0ece2] leading-relaxed">
                    {currentProblemSelection.selectionReason}
                  </p>
                </div>

                {/* Problem Summary */}
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-[#f0ece2]">Summary &amp; Approach Guidelines</h4>
                  <p className="text-xs text-[#9b9e9b] leading-relaxed">
                    {externalInfo?.summary}
                  </p>
                </div>

                {/* Stop Watch Indicator */}
                <div className="p-3 rounded-xl border border-white/5 bg-black/20 flex items-center justify-between text-xs font-mono">
                  <span className="text-[#9b9e9b]">Active Problem Time:</span>
                  <span className="text-[#f0ece2] font-bold">
                    {formatSeconds(problemStopwatchSeconds)}
                  </span>
                </div>
              </div>
            </div>

            {/* Right 5 Cols: Reflection & Submission Form */}
            <div className="lg:col-span-5 space-y-4">
              <div className="p-6 rounded-2xl border border-white/10 bg-[#121517] space-y-5">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <h3 className="text-sm font-semibold text-[#f0ece2]">Record Problem Outcome</h3>
                  {isCurrentSubmitted && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/20">
                      Already Submitted
                    </span>
                  )}
                </div>

                <div className="space-y-4 text-xs">
                  {/* Outcome Selector */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-mono text-[#9b9e9b] block">
                      Evaluation Outcome
                    </label>
                    <select
                      data-testid="problem-outcome-select"
                      value={problemOutcome}
                      onChange={(e) => setProblemOutcome(e.target.value as SubmissionOutcome)}
                      className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-[#f0ece2] focus:outline-none focus:border-[#c0a77e] font-mono text-xs cursor-pointer"
                    >
                      <option value="accepted">Accepted (All test cases passed)</option>
                      <option value="wrong_answer">Wrong Answer (Failed tests)</option>
                      <option value="time_limit_exceeded">Time Limit Exceeded (TLE)</option>
                      <option value="memory_limit_exceeded">Memory Limit Exceeded (MLE)</option>
                      <option value="runtime_error">Runtime Error</option>
                    </select>
                  </div>

                  {/* Likert Confidence Rating (1-5) */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-mono text-[#9b9e9b] flex items-center justify-between">
                      <span>Self-Reported Confidence (1-5)</span>
                      <span className="text-[#c0a77e] font-bold">{problemConfidence} / 5</span>
                    </label>
                    <div className="grid grid-cols-5 gap-1.5">
                      {[1, 2, 3, 4, 5].map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          data-testid={`confidence-rating-${lvl}`}
                          onClick={() => setProblemConfidence(lvl)}
                          className={`py-1.5 rounded-lg font-mono text-xs font-semibold border transition-all cursor-pointer ${
                            problemConfidence === lvl
                              ? 'bg-[#c0a77e] text-[#0a0c0d] border-[#c0a77e]'
                              : 'bg-white/5 border-white/10 text-[#9b9e9b] hover:text-[#f0ece2]'
                          }`}
                        >
                          {lvl}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* AI Assistance Level Disclosure */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-mono text-[#9b9e9b] block">
                      AI Assistance Disclosure
                    </label>
                    <select
                      data-testid="problem-ai-level-select"
                      value={problemAiLevel}
                      onChange={(e) => setProblemAiLevel(e.target.value as AIAssistanceLevel)}
                      className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-[#f0ece2] focus:outline-none focus:border-[#c0a77e] font-mono text-xs cursor-pointer"
                    >
                      <option value="none">None (Completely Independent)</option>
                      <option value="conceptual_hint">Conceptual Hint Only</option>
                      <option value="syntax_debugging">Syntax / Debugging Aid</option>
                      <option value="partial_solution">Partial Solution Provided</option>
                      <option value="full_solution_generated">Full Solution Generated</option>
                    </select>
                  </div>

                  {/* Failed Submissions Count */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-mono text-[#9b9e9b] block">
                      Failed Submissions Before Acceptance
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={20}
                      data-testid="failed-submissions-input"
                      value={problemFailedSubmissions}
                      onChange={(e) => setProblemFailedSubmissions(parseInt(e.target.value, 10) || 0)}
                      className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-[#f0ece2] focus:outline-none focus:border-[#c0a77e] font-mono text-xs"
                    />
                  </div>

                  {/* Student Reflective Notes */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-mono text-[#9b9e9b] block">
                      Reflective Notes / Hurdles Encountered
                    </label>
                    <textarea
                      rows={2}
                      data-testid="problem-notes-input"
                      value={problemNotes}
                      onChange={(e) => setProblemNotes(e.target.value)}
                      placeholder="e.g. Edge cases like empty inputs, recursion depth, or time complexity trade-offs..."
                      className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-[#f0ece2] focus:outline-none focus:border-[#c0a77e] text-xs resize-none"
                    />
                  </div>

                  {/* Submit Attempt Button */}
                  <button
                    type="button"
                    data-testid="submit-problem-btn"
                    onClick={handleSubmitProblem}
                    disabled={isSubmittingProblem}
                    className="w-full py-2.5 rounded-xl font-semibold bg-[#c0a77e] hover:bg-[#d4af37] text-[#0a0c0d] transition-all cursor-pointer shadow-md flex items-center justify-center gap-2 mt-4"
                  >
                    {isSubmittingProblem ? (
                      <RefreshCw size={14} className="animate-spin" />
                    ) : (
                      <CheckCircle2 size={14} />
                    )}
                    <span>{isCurrentSubmitted ? 'Update Problem Attempt' : 'Record Problem Attempt'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Modal: Confirm Finish Assessment */}
        {showConfirmFinish && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
            <div className="p-6 rounded-2xl border border-white/10 bg-[#161a1d] max-w-md w-full space-y-4 shadow-2xl">
              <div className="flex items-center gap-3">
                <CheckCircle2 size={24} className="text-[#c0a77e]" />
                <h3 className="text-base font-semibold text-[#f0ece2]">Finish Assessment?</h3>
              </div>
              <p className="text-xs text-[#9b9e9b] leading-relaxed">
                You have recorded reflections for {activeAssessment.submittedProblemIds.length} of{' '}
                {activeAssessment.problemSelections.length} problems. Finalizing will generate your objective performance debrief and update your knowledge mastery.
              </p>
              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  data-testid="cancel-finish-modal-btn"
                  onClick={() => setShowConfirmFinish(false)}
                  className="px-4 py-2 rounded-xl text-xs border border-white/10 hover:bg-white/5 text-[#f0ece2] cursor-pointer"
                >
                  Continue Solving
                </button>
                <button
                  type="button"
                  data-testid="confirm-finish-modal-btn"
                  onClick={handleCompleteAssessment}
                  disabled={isCompleting}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#c0a77e] hover:bg-[#d4af37] text-[#0a0c0d] cursor-pointer"
                >
                  {isCompleting ? 'Finalizing...' : 'Yes, Finish & Debrief'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal: Confirm Abandon Assessment */}
        {showConfirmAbandon && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
            <div className="p-6 rounded-2xl border border-rose-500/30 bg-[#161a1d] max-w-md w-full space-y-4 shadow-2xl">
              <div className="flex items-center gap-3">
                <AlertTriangle size={24} className="text-rose-400" />
                <h3 className="text-base font-semibold text-[#f0ece2]">Abandon Assessment Session?</h3>
              </div>
              <p className="text-xs text-[#9b9e9b] leading-relaxed">
                Are you sure you want to abandon this simulation? The session will be marked as abandoned and no final debrief will be computed.
              </p>
              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  data-testid="cancel-abandon-modal-btn"
                  onClick={() => setShowConfirmAbandon(false)}
                  className="px-4 py-2 rounded-xl text-xs border border-white/10 hover:bg-white/5 text-[#f0ece2] cursor-pointer"
                >
                  Keep Solving
                </button>
                <button
                  type="button"
                  data-testid="confirm-abandon-modal-btn"
                  onClick={handleAbandonAssessment}
                  disabled={isAbandoning}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-rose-500 hover:bg-rose-600 text-white cursor-pointer"
                >
                  {isAbandoning ? 'Abandoning...' : 'Yes, Abandon'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==========================================================================
  // RENDER STATE A: SETUP & FORMAT PICKER
  // ==========================================================================
  return (
    <div data-testid="assessment-setup-view" className="space-y-8 animate-fade-in">
      {/* Hero / Header Card */}
      <div className="p-6 md:p-8 rounded-2xl border border-white/10 bg-gradient-to-br from-[#121517] via-[#161a1d] to-[#121517] shadow-xl relative overflow-hidden">
        <div className="flex items-center gap-2 mb-2">
          <Clock size={16} className="text-[#c0a77e]" />
          <span className="text-[11px] font-mono uppercase tracking-wider text-[#c0a77e] font-semibold">
            Timed Coding-Round Assessment Simulator
          </span>
        </div>
        <h2 className="text-2xl md:text-3xl font-serif italic text-[#f0ece2] mb-2">
          Simulate Realistic Coding Rounds
        </h2>
        <p className="text-xs md:text-sm text-[#9b9e9b] max-w-2xl leading-relaxed">
          Test your problem-solving speed, endurance, and unassisted execution under strict time limits. Unlike generic problem sets, your attempts directly feed into Bayesian Knowledge Tracing without fabricated pass probabilities.
        </p>

        {/* Honest Architecture Disclaimer */}
        <div className="mt-4 p-3.5 rounded-xl border border-amber-500/20 bg-amber-500/5 flex items-start gap-3">
          <ShieldCheck size={16} className="text-amber-400 shrink-0 mt-0.5" />
          <p className="text-xs text-amber-200/90 leading-relaxed">
            <strong className="font-semibold text-amber-200">Objective diagnostic:</strong> Thought Trace assesses observable completion rates, speed, accuracy, and independent retention. It does NOT predict company hiring selection or claim an empirical probability of passing an interview.
          </p>
        </div>
      </div>

      {/* Global Notifications */}
      {errorMessage && (
        <div
          role="alert"
          className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs text-rose-300 flex items-center justify-between gap-3 animate-fade-in"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle size={16} className="text-rose-400 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="text-xs text-rose-400 hover:text-rose-200 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs text-emerald-300 flex items-center justify-between gap-3 animate-fade-in"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
            <span>{successMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMessage(null)}
            className="text-xs text-emerald-400 hover:text-emerald-200 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Assessment Format Configuration */}
      <div className="p-6 rounded-2xl border border-white/10 bg-[#121517] space-y-6">
        <h3 className="text-sm font-semibold text-[#f0ece2] flex items-center gap-2">
          <span>1. Choose Assessment Format</span>
        </h3>

        {/* Preset Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {/* Quick Diagnostic */}
          <div
            data-testid="preset-quick-diagnostic"
            onClick={() => setSelectedPreset('quick_diagnostic')}
            className={`p-5 rounded-xl border transition-all cursor-pointer space-y-3 ${
              selectedPreset === 'quick_diagnostic'
                ? 'border-[#c0a77e] bg-[#c0a77e]/10 shadow-md'
                : 'border-white/10 bg-white/[0.02] hover:bg-white/5'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-semibold text-[#c0a77e]">30 MINUTES</span>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-white/5 border border-white/10 text-[#f0ece2]">
                1 Problem
              </span>
            </div>
            <h4 className="text-sm font-semibold text-[#f0ece2]">Quick Diagnostic</h4>
            <p className="text-xs text-[#9b9e9b] leading-relaxed">
              Fast, high-focus evaluation targeting your weakest or highest-priority knowledge component.
            </p>
          </div>

          {/* Standard OA */}
          <div
            data-testid="preset-standard-oa"
            onClick={() => setSelectedPreset('standard_oa')}
            className={`p-5 rounded-xl border transition-all cursor-pointer space-y-3 ${
              selectedPreset === 'standard_oa'
                ? 'border-[#c0a77e] bg-[#c0a77e]/10 shadow-md'
                : 'border-white/10 bg-white/[0.02] hover:bg-white/5'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-semibold text-[#c0a77e]">60 MINUTES</span>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-white/5 border border-white/10 text-[#f0ece2]">
                2 Problems
              </span>
            </div>
            <h4 className="text-sm font-semibold text-[#f0ece2]">Standard Online Assessment</h4>
            <p className="text-xs text-[#9b9e9b] leading-relaxed">
              Realistic company screening format (Easy + Medium or Medium + Hard) under strict timer pressure.
            </p>
          </div>

          {/* Comprehensive Round */}
          <div
            data-testid="preset-comprehensive"
            onClick={() => setSelectedPreset('comprehensive')}
            className={`p-5 rounded-xl border transition-all cursor-pointer space-y-3 ${
              selectedPreset === 'comprehensive'
                ? 'border-[#c0a77e] bg-[#c0a77e]/10 shadow-md'
                : 'border-white/10 bg-white/[0.02] hover:bg-white/5'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-semibold text-[#c0a77e]">90 MINUTES</span>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-white/5 border border-white/10 text-[#f0ece2]">
                3 Problems
              </span>
            </div>
            <h4 className="text-sm font-semibold text-[#f0ece2]">Comprehensive Round</h4>
            <p className="text-xs text-[#9b9e9b] leading-relaxed">
              Full-length multi-topic technical screen testing algorithmic endurance and problem coverage.
            </p>
          </div>

          {/* Custom Preset */}
          <div
            data-testid="preset-custom"
            onClick={() => setSelectedPreset('custom')}
            className={`p-5 rounded-xl border transition-all cursor-pointer space-y-3 ${
              selectedPreset === 'custom'
                ? 'border-[#c0a77e] bg-[#c0a77e]/10 shadow-md'
                : 'border-white/10 bg-white/[0.02] hover:bg-white/5'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-semibold text-[#c0a77e]">CUSTOM</span>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-white/5 border border-white/10 text-[#f0ece2]">
                Flexible
              </span>
            </div>
            <h4 className="text-sm font-semibold text-[#f0ece2]">Custom Format</h4>
            <p className="text-xs text-[#9b9e9b] leading-relaxed">
              Configure tailored time limit (15–180 min) and problem count (1–5) to your goals.
            </p>
          </div>
        </div>

        {/* Custom Preset Controls */}
        {selectedPreset === 'custom' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl border border-[#c0a77e]/30 bg-[#c0a77e]/5 animate-fade-in">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#f0ece2]">
                Custom Duration (15–180 minutes)
              </label>
              <input
                type="number"
                min={15}
                max={180}
                data-testid="custom-duration-input"
                value={customDuration}
                onChange={(e) => setCustomDuration(Math.max(15, Math.min(180, parseInt(e.target.value, 10) || 60)))}
                className="w-full px-3.5 py-2 rounded-xl bg-black/40 border border-white/10 text-[#f0ece2] font-mono text-xs focus:outline-none focus:border-[#c0a77e]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#f0ece2]">
                Custom Problem Count (1–5 problems)
              </label>
              <input
                type="number"
                min={1}
                max={5}
                data-testid="custom-problem-count-input"
                value={customProblemCount}
                onChange={(e) => setCustomProblemCount(Math.max(1, Math.min(5, parseInt(e.target.value, 10) || 2)))}
                className="w-full px-3.5 py-2 rounded-xl bg-black/40 border border-white/10 text-[#f0ece2] font-mono text-xs focus:outline-none focus:border-[#c0a77e]"
              />
            </div>
          </div>
        )}

        {/* Company Target & Custom Settings */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-white/5">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#f0ece2]">
              Target Company Context (Optional)
            </label>
            <select
              data-testid="target-company-select"
              value={selectedCompanyId}
              onChange={(e) => setSelectedCompanyId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/10 text-[#f0ece2] focus:outline-none focus:border-[#c0a77e] text-xs cursor-pointer"
            >
              <option value="">General Algorithmic Benchmark (Balanced)</option>
              {companies.map((comp) => (
                <option key={comp.id} value={comp.id}>
                  {comp.displayName} ({comp.typicalDifficultyMix ? Object.entries(comp.typicalDifficultyMix).map(([k, v]) => `${v} ${k}`).join(', ') : 'Mixed'})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#f0ece2]">
              Session Title (Optional)
            </label>
            <input
              type="text"
              data-testid="assessment-title-input"
              value={assessmentTitle}
              onChange={(e) => setAssessmentTitle(e.target.value)}
              placeholder="e.g. Saturday Timed Simulation"
              className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/10 text-[#f0ece2] focus:outline-none focus:border-[#c0a77e] text-xs"
            />
          </div>
        </div>

        {/* Launch Button */}
        <div className="pt-2">
          <button
            type="button"
            data-testid="launch-assessment-btn"
            onClick={handleStartAssessment}
            disabled={isStarting}
            className="w-full sm:w-auto px-6 py-3 rounded-xl font-semibold bg-[#c0a77e] hover:bg-[#d4af37] text-[#0a0c0d] transition-all cursor-pointer shadow-lg flex items-center justify-center gap-2"
          >
            {isStarting ? (
              <RefreshCw size={16} className="animate-spin" />
            ) : (
              <Clock size={16} />
            )}
            <span>Start Timed Simulation</span>
          </button>
        </div>
      </div>

      {/* Simulation History Table */}
      <AssessmentHistoryTable
        assessments={history}
        isLoading={isLoadingHistory}
        onSelectAssessment={(asmt) => {
          setViewingAssessment(asmt);
        }}
      />
    </div>
  );
};

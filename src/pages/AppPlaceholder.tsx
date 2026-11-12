import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  LogOut,
  User as UserIcon,
  AlertCircle,
  LayoutDashboard,
  BookOpen,
  Target,
  Award,
  Sparkles,
  ArrowRight,
  Timer,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { apiClient, ApiError } from '../lib/apiClient';
import type { Attempt, SubmissionOutcome } from '../types/attempt';
import type { Problem } from '../types/problem';
import type { AttemptUpdatePayload } from '../lib/apiClient';
import { ProblemCatalog } from '../components/ProblemCatalog';
import { ActiveAttemptBanner } from '../components/ActiveAttemptBanner';
import { AttemptReflectionModal } from '../components/AttemptReflectionModal';
import { AttemptHistory } from '../components/AttemptHistory';
import { KnowledgeOverview } from '../components/KnowledgeOverview';
import { RecommendationsOverview } from '../components/RecommendationsOverview';
import { ProblemDetailModal } from '../components/ProblemDetailModal';
import { PreparationPlanView } from '../components/PreparationPlanView';
import { PostAttemptDebriefModal } from '../components/PostAttemptDebriefModal';
import { AssessmentSimulatorView } from '../components/AssessmentSimulator/AssessmentSimulatorView';

export function AppPlaceholder() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  // Active attempt session state
  const [activeAttempt, setActiveAttempt] = useState<Attempt | null>(null);
  const [activeProblem, setActiveProblem] = useState<Problem | null>(null);
  const [isStartingAttempt, setIsStartingAttempt] = useState<boolean>(false);
  const [isUpdatingAttempt, setIsUpdatingAttempt] = useState<boolean>(false);
  const [isReflectionModalOpen, setIsReflectionModalOpen] = useState<boolean>(false);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [staleAttemptNotice, setStaleAttemptNotice] = useState<{
    attemptId: string;
    problemTitle?: string;
    detail?: string;
  } | null>(null);
  const [historyRefreshTrigger, setHistoryRefreshTrigger] = useState<number>(0);
  const [selectedProblemForModal, setSelectedProblemForModal] = useState<Problem | null>(null);

  // Post-Attempt Pedagogical Debrief State (Phase 20)
  const [debriefContext, setDebriefContext] = useState<{
    problem: Problem;
    outcome: SubmissionOutcome;
  } | null>(null);

  // Active top-level navigation tab
  const [activeTab, setActiveTab] = useState<'dashboard' | 'practice' | 'preparation' | 'progress' | 'assessment'>('dashboard');

  // Recover in-progress attempt on mount / session change
  useEffect(() => {
    let isMounted = true;

    async function recoverActiveSession() {
      try {
        const response = await apiClient.listAttempts({
          status: 'in_progress',
          limit: 1,
        });

        if (!isMounted) return;

        if (response.items.length > 0) {
          const current = response.items[0];
          setActiveAttempt(current);

          try {
            const prob = await apiClient.getProblem(current.problemId);
            if (isMounted) setActiveProblem(prob);
          } catch {
            // Ignore problem metadata lookup failure gracefully
          }
        }
      } catch {
        // Ignore unauthenticated or network failures gracefully during initial recovery
      }
    }

    recoverActiveSession();

    return () => {
      isMounted = false;
    };
  }, [user?.uid]);

  const handleSignOut = async () => {
    try {
      await signOut();
      navigate('/login');
    } catch (err) {
      console.error('Sign out error:', err);
    }
  };

  const handleStartAttempt = async (problem: Problem) => {
    setSessionNotice(null);

    // Prevent starting concurrent attempt when one is already in progress
    if (activeAttempt) {
      setSessionNotice(
        `You already have an active attempt session in progress for "${
          activeProblem?.title || activeAttempt.problemId
        }". Please finish or abandon it before beginning another.`
      );
      return;
    }

    setIsStartingAttempt(true);
    try {
      const newAttempt = await apiClient.createAttempt({
        problemId: problem.id,
      });

      setActiveAttempt(newAttempt);
      setActiveProblem(problem);
      setHistoryRefreshTrigger((prev) => prev + 1);
    } catch (err) {
      if (err instanceof ApiError) {
        setSessionNotice(err.detail || err.title || 'Failed to start attempt session.');
      } else {
        setSessionNotice('Network error while starting attempt session.');
      }
    } finally {
      setIsStartingAttempt(false);
    }
  };

  const handleCompleteAttempt = async (payload: AttemptUpdatePayload) => {
    if (!activeAttempt) return;

    setIsUpdatingAttempt(true);
    setSessionNotice(null);
    try {
      // 1. Capture problem and outcome BEFORE clearing active state
      const completedProblem = activeProblem;
      const completedOutcome = payload.outcome || 'unknown';

      // 2. Await durable persistence in SQLite repository
      await apiClient.updateAttempt(activeAttempt.id, payload);

      // 3. Clear active session state and close reflection modal
      setActiveAttempt(null);
      setActiveProblem(null);
      setIsReflectionModalOpen(false);

      // 4. Trigger background refresh of knowledge states, recommendations, plan & history
      setHistoryRefreshTrigger((prev) => prev + 1);

      // 5. Open pedagogical debrief if problem metadata is available
      if (completedProblem) {
        setDebriefContext({
          problem: completedProblem,
          outcome: completedOutcome,
        });
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setIsReflectionModalOpen(false);
        setStaleAttemptNotice({
          attemptId: activeAttempt.id,
          problemTitle: activeProblem?.title,
          detail: err.detail || 'This active attempt was not found on the server.',
        });
      } else if (err instanceof ApiError) {
        const msg = err.detail || err.title || 'Failed to complete attempt.';
        setSessionNotice(msg);
        throw new Error(msg);
      } else {
        const msg = 'Network failure while completing attempt.';
        setSessionNotice(msg);
        throw new Error(msg);
      }
    } finally {
      setIsUpdatingAttempt(false);
    }
  };

  const handleAbandonAttempt = async () => {
    if (!activeAttempt) return;

    const elapsedSeconds = Math.max(
      0,
      Math.floor((Date.now() - new Date(activeAttempt.startedAt).getTime()) / 1000)
    );

    setIsUpdatingAttempt(true);
    setSessionNotice(null);
    try {
      await apiClient.updateAttempt(activeAttempt.id, {
        status: 'abandoned',
        elapsedTimeSeconds: elapsedSeconds,
      });

      setActiveAttempt(null);
      setActiveProblem(null);
      setHistoryRefreshTrigger((prev) => prev + 1);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setStaleAttemptNotice({
          attemptId: activeAttempt.id,
          problemTitle: activeProblem?.title,
          detail: err.detail || 'This active attempt was not found on the server.',
        });
      } else if (err instanceof ApiError) {
        setSessionNotice(err.detail || err.title || 'Failed to abandon attempt.');
      } else {
        setSessionNotice('Network failure while updating attempt.');
      }
    } finally {
      setIsUpdatingAttempt(false);
    }
  };

  const handleConfirmDiscardStaleAttempt = () => {
    setActiveAttempt(null);
    setActiveProblem(null);
    setStaleAttemptNotice(null);
    setSessionNotice(null);
  };

  const handleCancelDiscardStaleAttempt = () => {
    setStaleAttemptNotice(null);
  };

  return (
    <div className="site-shell min-h-screen flex flex-col justify-between p-6 md:p-12">
      <header className="site-header static flex justify-between items-center w-full max-w-6xl mx-auto py-4">
        <Link to="/" className="wordmark" aria-label="Thought Trace home">
          <span className="wordmark-mark">T</span>
          <span>Thought Trace</span>
        </Link>
        <div className="flex items-center gap-4">
          {user ? (
            <div className="flex items-center gap-3">
              {user.isDevLocal && (
                <span
                  data-testid="dev-local-indicator"
                  className="hidden sm:inline-flex items-center text-[10px] font-mono uppercase tracking-wider text-[#c0a77e] bg-[#c0a77e]/10 border border-[#c0a77e]/25 px-2 py-0.5 rounded"
                >
                  Local Dev (In-Memory)
                </span>
              )}
              <span className="text-xs text-[#f0ece2] inline-flex items-center gap-1.5 font-mono">
                <UserIcon size={13} className="text-[#c0a77e]" />
                {user.email || user.uid}
              </span>
              <button
                type="button"
                onClick={handleSignOut}
                className="text-xs text-[#9b9e9b] hover:text-[#f0ece2] inline-flex items-center gap-1 cursor-pointer"
                aria-label="Sign out"
              >
                <LogOut size={13} /> Sign out
              </button>
            </div>
          ) : (
            <Link to="/login" className="text-xs text-[#9b9e9b] hover:text-[#f0ece2]">
              Sign in
            </Link>
          )}
          <Link to="/" className="text-link inline-flex items-center gap-1.5 text-xs text-[#9b9e9b] hover:text-[#f0ece2]">
            <ArrowLeft size={14} /> Back to Landing Page
          </Link>
        </div>
      </header>

      <main className="w-full max-w-6xl mx-auto my-auto py-8 space-y-8">
        {/* Workspace Orientation Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/5 pb-6">
          <div>
            <p className="eyebrow">
              Application Workspace <span className="eyebrow-line" />
            </p>
            <h1 className="text-3xl md:text-4xl font-serif italic text-[#f0ece2] mb-2">
              Learning & Diagnostic Workspace
            </h1>
            <p className="text-xs md:text-sm text-[#9b9e9b] max-w-2xl leading-relaxed">
              Personalized algorithmic preparation powered by Bayesian Knowledge Tracing, adaptive problem recommendations, and target company roadmaps.
            </p>
          </div>
        </div>

        {/* Global Session Notice / Concurrent Attempt Warning */}
        {sessionNotice && (
          <div
            role="alert"
            className="p-4 rounded-xl border border-amber-500/20 bg-amber-500/10 text-xs text-amber-300 shadow-amber-sm flex items-start justify-between gap-3 animate-fade-in"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle size={16} className="text-amber-400 shrink-0 mt-0.5" />
              <div>
                <strong className="font-semibold block">Practice Session Notice</strong>
                {sessionNotice}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSessionNotice(null)}
              className="text-[#9b9e9b] hover:text-[#f0ece2] text-xs cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Active Attempt Session Banner (Always visible when active) */}
        {activeAttempt && (
          <div className="animate-fade-in">
            <ActiveAttemptBanner
              attempt={activeAttempt}
              problem={activeProblem}
              onComplete={() => setIsReflectionModalOpen(true)}
              onAbandon={handleAbandonAttempt}
              isUpdating={isUpdatingAttempt}
            />
          </div>
        )}

        {/* Primary Information Architecture Navigation Tabs */}
        <nav
          role="tablist"
          aria-label="Application workspaces"
          className="flex items-center gap-1.5 p-1.5 rounded-2xl bg-[#121517] border border-white/10 w-full overflow-x-auto scrollbar-none shadow-lg"
        >
          <button
            type="button"
            role="tab"
            id="tab-dashboard"
            aria-selected={activeTab === 'dashboard'}
            aria-controls="panel-dashboard"
            data-testid="tab-dashboard"
            onClick={() => setActiveTab('dashboard')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'dashboard'
                ? 'bg-[#c0a77e] text-[#0a0c0d] font-semibold shadow-md'
                : 'text-[#9b9e9b] hover:text-[#f0ece2] hover:bg-white/5'
            }`}
          >
            <LayoutDashboard size={15} />
            <span>Dashboard</span>
          </button>

          <button
            type="button"
            role="tab"
            id="tab-practice"
            aria-selected={activeTab === 'practice'}
            aria-controls="panel-practice"
            data-testid="tab-practice"
            onClick={() => setActiveTab('practice')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'practice'
                ? 'bg-[#c0a77e] text-[#0a0c0d] font-semibold shadow-md'
                : 'text-[#9b9e9b] hover:text-[#f0ece2] hover:bg-white/5'
            }`}
          >
            <BookOpen size={15} />
            <span>Practice Catalog</span>
          </button>

          <button
            type="button"
            role="tab"
            id="tab-preparation"
            aria-selected={activeTab === 'preparation'}
            aria-controls="panel-preparation"
            data-testid="tab-preparation"
            onClick={() => setActiveTab('preparation')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'preparation'
                ? 'bg-[#c0a77e] text-[#0a0c0d] font-semibold shadow-md'
                : 'text-[#9b9e9b] hover:text-[#f0ece2] hover:bg-white/5'
            }`}
          >
            <Target size={15} />
            <span>My Preparation</span>
          </button>

          <button
            type="button"
            role="tab"
            id="tab-progress"
            aria-selected={activeTab === 'progress'}
            aria-controls="panel-progress"
            data-testid="tab-progress"
            onClick={() => setActiveTab('progress')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'progress'
                ? 'bg-[#c0a77e] text-[#0a0c0d] font-semibold shadow-md'
                : 'text-[#9b9e9b] hover:text-[#f0ece2] hover:bg-white/5'
            }`}
          >
            <Award size={15} />
            <span>Progress &amp; Mastery</span>
          </button>

          <button
            type="button"
            role="tab"
            id="tab-assessment"
            aria-selected={activeTab === 'assessment'}
            aria-controls="panel-assessment"
            data-testid="tab-assessment"
            onClick={() => setActiveTab('assessment')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'assessment'
                ? 'bg-[#c0a77e] text-[#0a0c0d] font-semibold shadow-md'
                : 'text-[#9b9e9b] hover:text-[#f0ece2] hover:bg-white/5'
            }`}
          >
            <Timer size={15} />
            <span>Timed Assessment</span>
          </button>
        </nav>

        {/* ========================================================================= */}
        {/* TAB 1: DASHBOARD & ADAPTIVE QUEUE                                         */}
        {/* ========================================================================= */}
        <div
          role="tabpanel"
          id="panel-dashboard"
          aria-labelledby="tab-dashboard"
          data-testid="tabpanel-dashboard"
          className={activeTab === 'dashboard' ? 'space-y-8 animate-fade-in' : 'hidden'}
        >
          {/* Beginner Onboarding & Workflow Guide */}
          <div className="p-6 rounded-2xl border border-white/10 bg-gradient-to-br from-[#121517] via-[#161a1d] to-[#121517] shadow-xl">
            <div className="flex items-center gap-2 mb-3">
              <Sparkles size={16} className="text-[#c0a77e]" />
              <h2 className="text-base font-semibold text-[#f0ece2]">
                How Thought Trace Works &mdash; Guided 3-Step Loop
              </h2>
            </div>
            <p className="text-xs text-[#9b9e9b] mb-5 leading-relaxed">
              Thought Trace is not just a problem list. It continuously diagnoses your problem-solving process to optimize what you practice next.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl border border-white/5 bg-white/[0.02] space-y-2">
                <div className="flex items-center gap-2 text-xs font-mono font-semibold text-[#c0a77e]">
                  <span className="w-5 h-5 rounded-full bg-[#c0a77e]/20 flex items-center justify-center text-[11px]">1</span>
                  <span>Targeted Practice</span>
                </div>
                <p className="text-xs text-[#9b9e9b] leading-relaxed">
                  Start an attempt on a prescribed problem. Solve it independently on LeetCode or HackerRank while keeping the timer running.
                </p>
              </div>

              <div className="p-4 rounded-xl border border-white/5 bg-white/[0.02] space-y-2">
                <div className="flex items-center gap-2 text-xs font-mono font-semibold text-[#c0a77e]">
                  <span className="w-5 h-5 rounded-full bg-[#c0a77e]/20 flex items-center justify-center text-[11px]">2</span>
                  <span>Reflect &amp; Debrief</span>
                </div>
                <p className="text-xs text-[#9b9e9b] leading-relaxed">
                  Submit your attempt outcome, confidence rating, and cognitive notes. Receive instant canonical debriefs with pattern explanations.
                </p>
              </div>

              <div className="p-4 rounded-xl border border-white/5 bg-white/[0.02] space-y-2">
                <div className="flex items-center gap-2 text-xs font-mono font-semibold text-[#c0a77e]">
                  <span className="w-5 h-5 rounded-full bg-[#c0a77e]/20 flex items-center justify-center text-[11px]">3</span>
                  <span>Bayesian Mastery</span>
                </div>
                <p className="text-xs text-[#9b9e9b] leading-relaxed">
                  Our Bayesian Knowledge Tracing engine updates your skill estimates dynamically and re-sorts your next recommended practice problems.
                </p>
              </div>
            </div>
          </div>

          {/* Quick Hub Navigation Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-5 rounded-xl border border-white/10 bg-[#121517] hover:border-[#c0a77e]/30 transition-all flex flex-col justify-between">
              <div className="space-y-1.5 mb-4">
                <div className="flex items-center gap-2 text-[#c0a77e]">
                  <Target size={16} />
                  <span className="text-xs font-mono uppercase tracking-wider text-[#c0a77e]">Goal Planning</span>
                </div>
                <h3 className="text-sm font-semibold text-[#f0ece2]">Preparation Roadmap &amp; Readiness</h3>
                <p className="text-xs text-[#9b9e9b] leading-relaxed">
                  Set target company deadlines, calculate study hours feasibility, and follow tailored weekly milestones.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('preparation')}
                className="inline-flex items-center gap-1.5 text-xs text-[#c0a77e] hover:text-[#d4af37] font-medium cursor-pointer"
              >
                <span>View Full Preparation Roadmap</span>
                <ArrowRight size={13} />
              </button>
            </div>

            <div className="p-5 rounded-xl border border-white/10 bg-[#121517] hover:border-[#c0a77e]/30 transition-all flex flex-col justify-between">
              <div className="space-y-1.5 mb-4">
                <div className="flex items-center gap-2 text-[#c0a77e]">
                  <Award size={16} />
                  <span className="text-xs font-mono uppercase tracking-wider text-[#c0a77e]">Skill Mastery</span>
                </div>
                <h3 className="text-sm font-semibold text-[#f0ece2]">Cognitive Diagnostics &amp; History</h3>
                <p className="text-xs text-[#9b9e9b] leading-relaxed">
                  Inspect Bayesian probability scores across 10 algorithmic categories and review past attempt outcomes.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('progress')}
                className="inline-flex items-center gap-1.5 text-xs text-[#c0a77e] hover:text-[#d4af37] font-medium cursor-pointer"
              >
                <span>Explore Knowledge State &amp; History</span>
                <ArrowRight size={13} />
              </button>
            </div>

            <div className="p-5 rounded-xl border border-white/10 bg-[#121517] hover:border-[#c0a77e]/30 transition-all flex flex-col justify-between">
              <div className="space-y-1.5 mb-4">
                <div className="flex items-center gap-2 text-[#c0a77e]">
                  <Timer size={16} />
                  <span className="text-xs font-mono uppercase tracking-wider text-[#c0a77e]">Assessment</span>
                </div>
                <h3 className="text-sm font-semibold text-[#f0ece2]">Timed Coding Simulator</h3>
                <p className="text-xs text-[#9b9e9b] leading-relaxed">
                  Simulate realistic 30/60/90-minute online assessments with timer pressure and objective performance debriefs.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('assessment')}
                className="inline-flex items-center gap-1.5 text-xs text-[#c0a77e] hover:text-[#d4af37] font-medium cursor-pointer"
              >
                <span>Launch Timed Simulation</span>
                <ArrowRight size={13} />
              </button>
            </div>
          </div>

          {/* Primary Recommended Practice Queue Component */}
          <RecommendationsOverview
            onStartAttempt={handleStartAttempt}
            onSelectProblem={(prob) => setSelectedProblemForModal(prob)}
            activeProblemId={activeAttempt?.problemId || null}
            isStartingAttempt={isStartingAttempt}
            refreshTrigger={historyRefreshTrigger}
          />
        </div>

        {/* ========================================================================= */}
        {/* TAB 2: PROBLEM CATALOG                                                    */}
        {/* ========================================================================= */}
        <div
          role="tabpanel"
          id="panel-practice"
          aria-labelledby="tab-practice"
          data-testid="tabpanel-practice"
          className={activeTab === 'practice' ? 'space-y-8 animate-fade-in' : 'hidden'}
        >
          <ProblemCatalog
            onStartAttempt={handleStartAttempt}
            activeProblemId={activeAttempt?.problemId || null}
            isStartingAttempt={isStartingAttempt}
          />
        </div>

        {/* ========================================================================= */}
        {/* TAB 3: COMPANY PREPARATION ROADMAP                                        */}
        {/* ========================================================================= */}
        <div
          role="tabpanel"
          id="panel-preparation"
          aria-labelledby="tab-preparation"
          data-testid="tabpanel-preparation"
          className={activeTab === 'preparation' ? 'space-y-8 animate-fade-in' : 'hidden'}
        >
          <PreparationPlanView
            onStartAttempt={handleStartAttempt}
            onSelectProblem={(prob) => setSelectedProblemForModal(prob)}
            activeProblemId={activeAttempt?.problemId || null}
            refreshTrigger={historyRefreshTrigger}
          />
        </div>

        {/* ========================================================================= */}
        {/* TAB 4: SKILL MASTERY & ATTEMPT HISTORY                                    */}
        {/* ========================================================================= */}
        <div
          role="tabpanel"
          id="panel-progress"
          aria-labelledby="tab-progress"
          data-testid="tabpanel-progress"
          className={activeTab === 'progress' ? 'space-y-8 animate-fade-in' : 'hidden'}
        >
          {/* Bayesian Knowledge Tracing Cognitive State Overview */}
          <KnowledgeOverview refreshTrigger={historyRefreshTrigger} />

          {/* Student Attempt History Section */}
          <AttemptHistory refreshTrigger={historyRefreshTrigger} />
        </div>

        {/* ========================================================================= */}
        {/* TAB 5: TIMED CODING-ROUND ASSESSMENT SIMULATOR                            */}
        {/* ========================================================================= */}
        <div
          role="tabpanel"
          id="panel-assessment"
          aria-labelledby="tab-assessment"
          data-testid="tabpanel-assessment"
          className={activeTab === 'assessment' ? 'space-y-8 animate-fade-in' : 'hidden'}
        >
          <AssessmentSimulatorView
            onSessionCompleted={() => setHistoryRefreshTrigger((prev) => prev + 1)}
            onNavigateToPractice={() => setActiveTab('practice')}
            onNavigateToSkill={() => setActiveTab('practice')}
          />
        </div>
      </main>

      {/* Stale Active Attempt Recovery Dialog (Phase 12B) */}
      {staleAttemptNotice && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="stale-attempt-title"
          aria-describedby="stale-attempt-desc"
          data-testid="stale-attempt-recovery-dialog"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in"
        >
          <div className="w-full max-w-md p-6 rounded-2xl border border-white/10 bg-[#121517] shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                <AlertCircle size={20} />
              </div>
              <div>
                <h2 id="stale-attempt-title" className="text-base font-semibold text-[#f0ece2]">
                  Active Attempt Not Found on Server
                </h2>
                <span className="text-[11px] font-mono text-amber-400/90">
                  HTTP 404 &bull; Stale Session Detected
                </span>
              </div>
            </div>

            <div id="stale-attempt-desc" className="text-xs text-[#9b9e9b] leading-relaxed space-y-2">
              <p>
                The active attempt session <code className="font-mono text-[#f0ece2] bg-white/5 px-1.5 py-0.5 rounded">{staleAttemptNotice.attemptId}</code>
                {staleAttemptNotice.problemTitle ? ` for "${staleAttemptNotice.problemTitle}"` : ''} does not exist on the server.
              </p>
              <p>
                This typically occurs when the backend server was restarted or the attempt record was removed. The server cannot record updates for an attempt it does not recognize.
              </p>
              <p className="text-[#f0ece2]/90">
                You can safely discard this stale local attempt to unlock the problem catalog and start new practice sessions.
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
              <button
                type="button"
                data-testid="cancel-stale-recovery-button"
                onClick={handleCancelDiscardStaleAttempt}
                className="px-4 py-2 rounded-lg text-xs font-medium text-[#9b9e9b] hover:text-[#f0ece2] bg-white/5 hover:bg-white/10 border border-white/10 transition-colors cursor-pointer"
              >
                Keep Session
              </button>
              <button
                type="button"
                data-testid="discard-stale-attempt-button"
                onClick={handleConfirmDiscardStaleAttempt}
                className="px-4 py-2 rounded-lg text-xs font-medium text-[#0a0c0d] bg-amber-400 hover:bg-amber-300 transition-all cursor-pointer font-semibold shadow-md active:translate-y-0.5"
              >
                Discard Stale Session &amp; Resume
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Completion & Reflection Modal */}
      {isReflectionModalOpen && activeAttempt && (
        <AttemptReflectionModal
          attempt={activeAttempt}
          problem={activeProblem}
          onClose={() => setIsReflectionModalOpen(false)}
          onSubmit={handleCompleteAttempt}
          isSubmitting={isUpdatingAttempt}
        />
      )}

      {/* Problem Detail Modal from Recommendations */}
      {selectedProblemForModal && (
        <ProblemDetailModal
          problemId={selectedProblemForModal.id}
          onClose={() => setSelectedProblemForModal(null)}
          onStartAttempt={handleStartAttempt}
          isCurrentActive={activeAttempt?.problemId === selectedProblemForModal.id}
          isStartingAttempt={isStartingAttempt}
        />
      )}

      {/* Post-Attempt Pedagogical Debrief Modal (Phase 20) */}
      {debriefContext && (
        <PostAttemptDebriefModal
          problem={debriefContext.problem}
          outcome={debriefContext.outcome}
          onClose={() => setDebriefContext(null)}
        />
      )}

      <footer className="w-full max-w-6xl mx-auto py-4 text-center text-xs text-[#6d726e]">
        Thought Trace &copy; 2026 &bull; Architecture Phase 5.5 Student Attempt Workflow
      </footer>
    </div>
  );
}

export default AppPlaceholder;

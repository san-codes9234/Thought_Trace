import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  Target,
  Calendar,
  Clock,
  Building2,
  AlertCircle,
  RefreshCw,
  Info,
  ShieldAlert,
} from 'lucide-react';
import { apiClient, ApiError } from '../lib/apiClient';
import type { CompanyAssessmentProfile } from '../types/company';
import { VenomButton } from './VenomButton';
import type {
  AssessmentType,
  StudentPreparationGoal,
  StudentPreparationGoalCreatePayload,
} from '../types/goal';

export interface PreparationGoalModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGoalSaved: (goal: StudentPreparationGoal) => void;
  currentGoal?: StudentPreparationGoal | null;
}

const ASSESSMENT_TYPE_OPTIONS: { value: AssessmentType; label: string; desc: string }[] = [
  {
    value: 'online_assessment',
    label: 'Online Assessment (OA)',
    desc: 'Automated algorithmic screen (e.g. HackerRank, CodeSignal).',
  },
  {
    value: 'technical_screen',
    label: 'Technical Phone Screen',
    desc: 'Live 1:1 collaborative coding session with an engineer.',
  },
  {
    value: 'onsite_interview',
    label: 'Onsite / Virtual Loop',
    desc: 'Multi-round in-depth algorithmic and problem-solving interview.',
  },
  {
    value: 'diagnostic_baseline',
    label: 'Diagnostic Baseline',
    desc: 'General self-paced mastery track across core DSA concepts.',
  },
];

export const PreparationGoalModal: React.FC<PreparationGoalModalProps> = ({
  isOpen,
  onClose,
  onGoalSaved,
  currentGoal,
}) => {
  // Available companies fetched from live API
  const [companies, setCompanies] = useState<CompanyAssessmentProfile[]>([]);
  const [isLoadingCompanies, setIsLoadingCompanies] = useState<boolean>(false);
  const [companyFetchError, setCompanyFetchError] = useState<string | null>(null);

  // Form inputs
  const [targetCompanyId, setTargetCompanyId] = useState<string>('');
  const [targetRole, setTargetRole] = useState<string>('Software Engineer');
  const [assessmentType, setAssessmentType] = useState<AssessmentType>('online_assessment');
  const [deadlineDate, setDeadlineDate] = useState<string>('');
  const [dailyStudyHours, setDailyStudyHours] = useState<number>(1.5);
  const [studyDaysPerWeek, setStudyDaysPerWeek] = useState<number>(5);

  // Validation and submission state
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Format date into local YYYY-MM-DD string avoiding UTC timezone drift
  const formatLocalDate = (d: Date): string => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  // Compute valid date bounds using local calendar dates
  const today = new Date();
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  const minDate = formatLocalDate(tomorrow);

  // Compute max date (1 year in the future, handling leap year Feb 29 -> Feb 28)
  const targetYear = today.getFullYear() + 1;
  const isLeapDay = today.getMonth() === 1 && today.getDate() === 29;
  const maxFuture = isLeapDay
    ? new Date(targetYear, 1, 28)
    : new Date(targetYear, today.getMonth(), today.getDate());
  const maxDate = formatLocalDate(maxFuture);

  // Fetch companies on mount or modal open
  const fetchCompanies = useCallback(async () => {
    setIsLoadingCompanies(true);
    setCompanyFetchError(null);
    try {
      const resp = await apiClient.getCompanies();
      setCompanies(resp.items || []);
    } catch (err) {
      if (err instanceof ApiError) {
        setCompanyFetchError(err.detail || err.title || 'Failed to load company profiles.');
      } else {
        setCompanyFetchError('Network error while loading company profiles.');
      }
    } finally {
      setIsLoadingCompanies(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      fetchCompanies();
    }
  }, [isOpen, fetchCompanies]);

  // Initialize form from currentGoal if available
  useEffect(() => {
    if (isOpen) {
      if (currentGoal) {
        setTargetCompanyId(currentGoal.targetCompanyId || '');
        setTargetRole(currentGoal.targetRole || 'Software Engineer');
        setAssessmentType(currentGoal.assessmentType || 'online_assessment');
        setDeadlineDate(currentGoal.deadlineDate || '');
        setDailyStudyHours(currentGoal.dailyStudyHours || 1.5);
        setStudyDaysPerWeek(currentGoal.studyDaysPerWeek || 5);
      } else {
        // Reset to clean defaults without preselecting a company or deadline
        setTargetCompanyId('');
        setTargetRole('Software Engineer');
        setAssessmentType('online_assessment');
        setDeadlineDate('');
        setDailyStudyHours(1.5);
        setStudyDaysPerWeek(5);
      }
      setFieldErrors({});
      setFormError(null);
    }
  }, [isOpen, currentGoal]);

  // Handle keyboard escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }
  }, [isOpen, onClose, isSubmitting]);

  if (!isOpen) return null;

  // Selected company profile metadata for disclaimers
  const selectedCompany = companies.find((c) => c.id === targetCompanyId);

  // Validate form client-side
  const validate = (): boolean => {
    const errors: Record<string, string> = {};

    if (!targetRole.trim() || targetRole.trim().length < 2) {
      errors.targetRole = 'Target role must be at least 2 characters.';
    } else if (targetRole.trim().length > 100) {
      errors.targetRole = 'Target role cannot exceed 100 characters.';
    }

    if (!deadlineDate) {
      errors.deadlineDate = 'Assessment deadline date is required.';
    } else {
      if (deadlineDate < minDate) {
        errors.deadlineDate = 'Deadline must be in the future (tomorrow or later).';
      } else if (deadlineDate > maxDate) {
        errors.deadlineDate = 'Deadline cannot exceed 1 year in the future.';
      }
    }

    if (isNaN(dailyStudyHours) || dailyStudyHours < 0.5 || dailyStudyHours > 8.0) {
      errors.dailyStudyHours = 'Daily study hours must be between 0.5 and 8.0.';
    }

    if (
      isNaN(studyDaysPerWeek) ||
      !Number.isInteger(studyDaysPerWeek) ||
      studyDaysPerWeek < 1 ||
      studyDaysPerWeek > 7
    ) {
      errors.studyDaysPerWeek = 'Study days must be an integer between 1 and 7.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!validate()) {
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: StudentPreparationGoalCreatePayload = {
        targetCompanyId: targetCompanyId ? targetCompanyId : undefined,
        targetRole: targetRole.trim(),
        assessmentType,
        deadlineDate,
        dailyStudyHours,
        studyDaysPerWeek,
      };

      const savedGoal = await apiClient.createOrUpdateGoal(payload);
      onGoalSaved(savedGoal);
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409) {
          setFormError(`Conflict: ${err.detail || 'An active goal already conflicts with this update.'}`);
        } else if (err.status === 422) {
          if (err.validationErrors && err.validationErrors.length > 0) {
            const mapped: Record<string, string> = {};
            for (const ve of err.validationErrors) {
              mapped[ve.field] = ve.message;
            }
            setFieldErrors(mapped);
            setFormError('Please resolve the highlighted validation issues.');
          } else {
            setFormError(err.detail || 'Validation failed. Please verify all fields.');
          }
        } else if (err.status === 401) {
          setFormError('Session expired. Please sign in again.');
        } else {
          setFormError(err.detail || err.title || 'Failed to save preparation goal.');
        }
      } else {
        setFormError('Network communication failure. Please check your connection and retry.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="goal-modal-title"
      data-testid="preparation-goal-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
    >
      <div className="relative w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl border border-[#c0a77e]/50 bg-gradient-to-b from-[#281a13]/85 via-[#141719] to-[#121517] p-6 md:p-8 shadow-amber-xl text-[#f0ece2]">
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          disabled={isSubmitting}
          aria-label="Close dialog"
          data-testid="goal-modal-close-btn"
          className="absolute top-5 right-5 p-2 rounded-lg text-[#9b9e9b] hover:text-[#f0ece2] hover:bg-white/5 transition-colors cursor-pointer disabled:opacity-40"
        >
          <X size={18} />
        </button>

        {/* Modal Header */}
        <div className="mb-6 space-y-1">
          <div className="flex items-center gap-2 text-xs font-mono tracking-wider uppercase text-[#c0a77e]">
            <Target size={14} />
            <span>Placement Preparation Goal</span>
          </div>
          <h2
            id="goal-modal-title"
            className="text-2xl font-serif italic text-[#f0ece2]"
          >
            {currentGoal ? 'Update Preparation Goal' : 'Configure Preparation Goal'}
          </h2>
          <p className="text-xs text-[#9b9e9b] leading-relaxed">
            Configure your target interview deadline and available study capacity. Thought Trace generates a deterministic, adaptive DSA schedule aligned with your Bayesian Knowledge Tracing mastery states.
          </p>
        </div>

        {/* Global Error Banner */}
        {formError && (
          <div
            role="alert"
            data-testid="goal-form-error"
            className="mb-6 p-4 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs text-rose-300 flex items-start gap-3"
          >
            <AlertCircle size={16} className="text-rose-400 shrink-0 mt-0.5" />
            <div>
              <strong className="font-semibold block mb-0.5">Submission Error</strong>
              <span>{formError}</span>
            </div>
          </div>
        )}

        <form noValidate onSubmit={handleSubmit} className="space-y-6">
          {/* Section 1: Target Company */}
          <div className="space-y-2">
            <label
              htmlFor="goal-target-company"
              className="text-xs font-mono uppercase tracking-wider text-[#c0a77e] flex items-center justify-between"
            >
              <span className="flex items-center gap-1.5">
                <Building2 size={13} />
                <span>1. Target Company Assessment Profile</span>
              </span>
              {isLoadingCompanies && (
                <span className="text-[11px] text-[#9b9e9b] flex items-center gap-1 normal-case font-sans">
                  <RefreshCw size={11} className="animate-spin" /> Loading profiles...
                </span>
              )}
            </label>

            {companyFetchError ? (
              <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs text-amber-300 flex items-center justify-between">
                <span>{companyFetchError}</span>
                <button
                  type="button"
                  onClick={fetchCompanies}
                  className="text-xs font-mono underline hover:text-amber-200 cursor-pointer"
                >
                  Retry
                </button>
              </div>
            ) : (
              <select
                id="goal-target-company"
                data-testid="goal-company-select"
                value={targetCompanyId}
                onChange={(e) => setTargetCompanyId(e.target.value)}
                disabled={isLoadingCompanies || isSubmitting}
                className="w-full bg-[#0a0c0d] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-[#f0ece2] focus:border-[#c0a77e] focus:outline-none transition-colors"
              >
                <option value="">General Diagnostic Baseline (No company-specific profile)</option>
                {companies.map((comp) => (
                  <option key={comp.id} value={comp.id}>
                    {comp.displayName} ({comp.tier.replace('_', ' ').toUpperCase()})
                  </option>
                ))}
              </select>
            )}

            {/* Profile Provenance & Limitations Disclaimer */}
            {selectedCompany ? (
              <div
                data-testid="company-disclaimer-box"
                className="p-3.5 rounded-xl border border-[#c0a77e]/20 bg-[#c0a77e]/5 text-xs space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#f0ece2] text-xs">
                    {selectedCompany.displayName}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {selectedCompany.archetype && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono border uppercase tracking-wider border-[#c0a77e]/30 bg-[#c0a77e]/10 text-[#c0a77e]">
                        {selectedCompany.archetype.replace(/_/g, ' ')}
                      </span>
                    )}
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-mono border uppercase tracking-wider ${
                        selectedCompany.confidence === 'public_docs_verified' ||
                        selectedCompany.confidence === 'confirmed_public_baseline'
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                          : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                      }`}
                    >
                      {selectedCompany.confidence.replace(/_/g, ' ')}
                    </span>
                  </div>
                </div>
                <p className="text-[11px] text-[#9b9e9b]">
                  <strong className="text-[#f0ece2]/80">Format: </strong>
                  {selectedCompany.assessmentFormat}
                </p>
                {selectedCompany.typicalDifficultyMix && (
                  <div className="pt-1 space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#9b9e9b]">Target Assessment Difficulty Mix:</span>
                      <span className="font-mono text-[#f0ece2]">
                        Easy {Math.round((selectedCompany.typicalDifficultyMix.easy || 0) * 100)}% • Med {Math.round((selectedCompany.typicalDifficultyMix.medium || 0) * 100)}% • Hard {Math.round((selectedCompany.typicalDifficultyMix.hard || 0) * 100)}%
                      </span>
                    </div>
                    <p
                      data-testid="difficulty-limitation-note"
                      className="text-[10px] text-amber-400/90 leading-tight"
                    >
                      Note: Difficulty percentages describe the employer's assessment benchmark. The current curated catalog contains Easy and Medium problems only; the generated roadmap does not currently guarantee Hard-problem practice.
                    </p>
                  </div>
                )}
                {selectedCompany.limitationsDisclaimer && (
                  <p className="text-[11px] text-amber-300/80 italic">
                    {selectedCompany.limitationsDisclaimer}
                  </p>
                )}
                {selectedCompany.nonDsaGuidance && selectedCompany.nonDsaGuidance.length > 0 && (
                  <div className="pt-2 border-t border-white/5 space-y-1">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#c0a77e] block">
                      Non-DSA Assessment Guidance:
                    </span>
                    <ul className="list-disc list-inside text-[11px] text-[#9b9e9b] space-y-0.5">
                      {selectedCompany.nonDsaGuidance.map((item, idx) => (
                        <li key={idx} className="leading-snug">{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <p className="text-[10px] text-[#6d726e] font-mono pt-1">
                  Source: {selectedCompany.sourceCitation}
                </p>
              </div>
            ) : (
              <div
                data-testid="general-baseline-note"
                className="p-3 rounded-xl border border-white/5 bg-white/[0.02] text-xs text-[#9b9e9b] flex items-start gap-2"
              >
                <Info size={14} className="text-[#c0a77e] shrink-0 mt-0.5" />
                <p className="text-[11px] leading-relaxed">
                  General Baseline applies balanced topic weights across all foundational data structures and algorithms without tailoring topic priority to a single employer.
                </p>
              </div>
            )}
          </div>

          {/* Section 2: Target Role & Assessment Stage */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="goal-target-role"
                className="text-xs font-mono uppercase tracking-wider text-[#c0a77e] block"
              >
                2. Target Role *
              </label>
              <input
                id="goal-target-role"
                data-testid="goal-target-role-input"
                type="text"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                disabled={isSubmitting}
                placeholder="e.g. Software Engineer, SDE-1"
                className={`w-full bg-[#0a0c0d] border rounded-xl px-4 py-2.5 text-xs text-[#f0ece2] focus:outline-none transition-colors ${
                  fieldErrors.targetRole
                    ? 'border-rose-500/50 focus:border-rose-500'
                    : 'border-white/10 focus:border-[#c0a77e]'
                }`}
              />
              {fieldErrors.targetRole && (
                <p className="text-[11px] text-rose-400 font-mono">{fieldErrors.targetRole}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="goal-assessment-type"
                className="text-xs font-mono uppercase tracking-wider text-[#c0a77e] block"
              >
                3. Assessment Stage
              </label>
              <select
                id="goal-assessment-type"
                data-testid="goal-assessment-type-select"
                value={assessmentType}
                onChange={(e) => setAssessmentType(e.target.value as AssessmentType)}
                disabled={isSubmitting}
                className="w-full bg-[#0a0c0d] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-[#f0ece2] focus:border-[#c0a77e] focus:outline-none transition-colors"
              >
                {ASSESSMENT_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Section 3: Assessment Deadline */}
          <div className="space-y-1.5">
            <label
              htmlFor="goal-deadline-date"
              className="text-xs font-mono uppercase tracking-wider text-[#c0a77e] flex items-center justify-between"
            >
              <span className="flex items-center gap-1.5">
                <Calendar size={13} />
                <span>4. Assessment / Target Deadline *</span>
              </span>
              <span className="text-[11px] text-[#9b9e9b] normal-case font-sans">
                (Tomorrow to 1 year ahead)
              </span>
            </label>
            <input
              id="goal-deadline-date"
              data-testid="goal-deadline-input"
              type="date"
              min={minDate}
              max={maxDate}
              value={deadlineDate}
              onChange={(e) => setDeadlineDate(e.target.value)}
              disabled={isSubmitting}
              className={`w-full bg-[#0a0c0d] border rounded-xl px-4 py-2.5 text-xs text-[#f0ece2] focus:outline-none transition-colors ${
                fieldErrors.deadlineDate
                  ? 'border-rose-500/50 focus:border-rose-500'
                  : 'border-white/10 focus:border-[#c0a77e]'
              }`}
            />
            {fieldErrors.deadlineDate && (
              <p className="text-[11px] text-rose-400 font-mono">{fieldErrors.deadlineDate}</p>
            )}
            {deadlineDate && (
              <p className="text-[11px] text-[#9b9e9b]">
                Target Date:{' '}
                <span className="text-[#f0ece2] font-mono">
                  {new Date(deadlineDate + 'T00:00:00').toLocaleDateString(undefined, {
                    weekday: 'short',
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                  })}
                </span>
              </p>
            )}
          </div>

          {/* Section 4: Study Capacity (Daily Hours and Weekly Days) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="goal-daily-hours"
                className="text-xs font-mono uppercase tracking-wider text-[#c0a77e] flex items-center gap-1.5"
              >
                <Clock size={13} />
                <span>5. Daily Study Hours (0.5 – 8.0) *</span>
              </label>
              <input
                id="goal-daily-hours"
                data-testid="goal-daily-hours-input"
                type="number"
                step="0.5"
                min="0.5"
                max="8.0"
                value={dailyStudyHours}
                onChange={(e) => setDailyStudyHours(parseFloat(e.target.value))}
                disabled={isSubmitting}
                className={`w-full bg-[#0a0c0d] border rounded-xl px-4 py-2.5 text-xs text-[#f0ece2] focus:outline-none transition-colors font-mono ${
                  fieldErrors.dailyStudyHours
                    ? 'border-rose-500/50 focus:border-rose-500'
                    : 'border-white/10 focus:border-[#c0a77e]'
                }`}
              />
              {fieldErrors.dailyStudyHours && (
                <p className="text-[11px] text-rose-400 font-mono">
                  {fieldErrors.dailyStudyHours}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="goal-study-days"
                className="text-xs font-mono uppercase tracking-wider text-[#c0a77e] flex items-center gap-1.5"
              >
                <Calendar size={13} />
                <span>6. Study Days / Week (1 – 7) *</span>
              </label>
              <input
                id="goal-study-days"
                data-testid="goal-study-days-input"
                type="number"
                step="1"
                min="1"
                max="7"
                value={studyDaysPerWeek}
                onChange={(e) => setStudyDaysPerWeek(parseInt(e.target.value, 10))}
                disabled={isSubmitting}
                className={`w-full bg-[#0a0c0d] border rounded-xl px-4 py-2.5 text-xs text-[#f0ece2] focus:outline-none transition-colors font-mono ${
                  fieldErrors.studyDaysPerWeek
                    ? 'border-rose-500/50 focus:border-rose-500'
                    : 'border-white/10 focus:border-[#c0a77e]'
                }`}
              />
              {fieldErrors.studyDaysPerWeek && (
                <p className="text-[11px] text-rose-400 font-mono">
                  {fieldErrors.studyDaysPerWeek}
                </p>
              )}
            </div>
          </div>

          {/* Honest Pedagogical Notice */}
          <div className="p-3.5 rounded-xl border border-white/5 bg-white/[0.02] text-xs text-[#9b9e9b] flex items-start gap-2.5">
            <ShieldAlert size={15} className="text-[#c0a77e] shrink-0 mt-0.5" />
            <p className="text-[11px] leading-relaxed">
              <strong className="text-[#f0ece2]">Planning Transparency: </strong>
              Thought Trace constructs a preparation roadmap based on curriculum prerequisites and Bayesian Knowledge Tracing mastery states. The plan schedules practice for unassessed and developing topics, but does not simulate guaranteed selection or fabricate company assessment probability.
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-3 pt-4 border-t border-white/10">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              data-testid="goal-modal-cancel-btn"
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl text-xs text-[#9b9e9b] hover:text-[#f0ece2] hover:bg-white/5 border border-transparent transition-colors cursor-pointer disabled:opacity-40"
            >
              Cancel
            </button>
            <VenomButton
              type="submit"
              disabled={isSubmitting}
              data-testid="goal-modal-submit-btn"
              label={
                isSubmitting
                  ? 'Generating Schedule...'
                  : currentGoal
                    ? 'Update Goal & Plan'
                    : 'Generate Preparation Plan'
              }
              size={42}
              stageHeight={58}
              stageWidth={230}
            />
          </div>
        </form>
      </div>
    </div>
  );
};

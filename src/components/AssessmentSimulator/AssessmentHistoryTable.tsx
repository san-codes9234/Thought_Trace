import React from 'react';
import { CheckCircle2, XCircle, Clock, Award, ArrowRight, ShieldCheck, AlertCircle } from 'lucide-react';
import type { AssessmentResponse } from '../../types/assessment';

interface AssessmentHistoryTableProps {
  assessments: AssessmentResponse[];
  isLoading: boolean;
  onSelectAssessment: (assessment: AssessmentResponse) => void;
}

export const AssessmentHistoryTable: React.FC<AssessmentHistoryTableProps> = ({
  assessments,
  isLoading,
  onSelectAssessment,
}) => {
  if (isLoading) {
    return (
      <div className="p-8 rounded-2xl border border-white/10 bg-[#121517] text-center space-y-3">
        <div className="w-6 h-6 border-2 border-[#c0a77e] border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-xs text-[#9b9e9b]">Loading assessment records...</p>
      </div>
    );
  }

  if (assessments.length === 0) {
    return (
      <div
        data-testid="assessment-history-empty"
        className="p-8 rounded-2xl border border-dashed border-white/10 bg-[#121517]/50 text-center space-y-3"
      >
        <Award size={28} className="text-[#9b9e9b]/50 mx-auto" />
        <h4 className="text-sm font-semibold text-[#f0ece2]">No Timed Assessments Recorded Yet</h4>
        <p className="text-xs text-[#9b9e9b] max-w-md mx-auto leading-relaxed">
          Launch a 30-minute quick diagnostic or a 60-minute standard online assessment to practice under realistic constraints and generate objective performance debriefs.
        </p>
      </div>
    );
  }

  const formatSeconds = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const remainingSec = sec % 60;
    if (mins === 0) return `${remainingSec}s`;
    return `${mins}m ${remainingSec}s`;
  };

  const formatDate = (isoString: string) => {
    try {
      const date = new Date(isoString);
      return date.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return isoString;
    }
  };

  return (
    <div
      data-testid="assessment-history-container"
      className="space-y-3"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-[#f0ece2] flex items-center gap-2">
          <span>Simulation History</span>
          <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-white/5 text-[#9b9e9b] border border-white/10">
            {assessments.length} sessions
          </span>
        </h3>
        <p className="text-[11px] text-[#9b9e9b]">Observable preparation metrics only</p>
      </div>

      <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#121517] shadow-lg">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-white/10 bg-white/[0.02] text-[#9b9e9b] font-mono uppercase text-[10px] tracking-wider">
              <th className="py-3 px-4">Session & Date</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4">Result</th>
              <th className="py-3 px-4">Active Time</th>
              <th className="py-3 px-4">Independence</th>
              <th className="py-3 px-4">Weak Skills Identified</th>
              <th className="py-3 px-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {assessments.map((asmt) => {
              const summary = asmt.summary;
              const isCompleted = asmt.status === 'completed';
              const isAbandoned = asmt.status === 'abandoned';
              const isExpired = asmt.status === 'expired';

              let statusBadge = (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-medium border bg-[#c0a77e]/10 text-[#c0a77e] border-[#c0a77e]/30">
                  <Clock size={10} /> In Progress
                </span>
              );

              if (isCompleted) {
                statusBadge = (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-medium border bg-emerald-500/10 text-emerald-400 border-emerald-500/20">
                    <CheckCircle2 size={10} /> Completed
                  </span>
                );
              } else if (isAbandoned) {
                statusBadge = (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-medium border bg-white/5 text-[#9b9e9b] border-white/10">
                    <XCircle size={10} /> Abandoned
                  </span>
                );
              } else if (isExpired) {
                statusBadge = (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-medium border bg-rose-500/10 text-rose-400 border-rose-500/20">
                    <AlertCircle size={10} /> Expired
                  </span>
                );
              }

              return (
                <tr
                  key={asmt.id}
                  data-testid={`history-row-${asmt.id}`}
                  className="hover:bg-white/[0.02] transition-colors"
                >
                  <td className="py-3.5 px-4 font-medium text-[#f0ece2]">
                    <div className="font-semibold text-xs text-[#f0ece2]">{asmt.title}</div>
                    <div className="text-[10px] text-[#9b9e9b] font-mono">{formatDate(asmt.startedAt)}</div>
                  </td>
                  <td className="py-3.5 px-4">{statusBadge}</td>
                  <td className="py-3.5 px-4">
                    {summary ? (
                      <span className="font-mono text-xs">
                        <span className="text-emerald-400 font-bold">{summary.acceptedCount}</span>
                        <span className="text-[#9b9e9b]"> / {summary.totalProblems} accepted</span>
                      </span>
                    ) : (
                      <span className="text-[#9b9e9b] text-[11px]">—</span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-[#f0ece2] font-mono">
                    {summary ? formatSeconds(summary.totalTimeSpentSeconds) : `${asmt.durationMinutes}m limit`}
                  </td>
                  <td className="py-3.5 px-4">
                    {summary ? (
                      <div className="flex items-center gap-1 text-[11px]">
                        <ShieldCheck size={12} className={summary.independentCount > 0 ? 'text-emerald-400' : 'text-[#9b9e9b]'} />
                        <span className="text-[#f0ece2] font-mono">{summary.independentCount} unassisted</span>
                        {summary.aiAssistedCount > 0 && (
                          <span className="text-amber-400/80 text-[10px]">({summary.aiAssistedCount} w/ AI)</span>
                        )}
                      </div>
                    ) : (
                      <span className="text-[#9b9e9b] text-[11px]">—</span>
                    )}
                  </td>
                  <td className="py-3.5 px-4">
                    {summary && summary.weakSkillsIdentified.length > 0 ? (
                      <div className="flex flex-wrap gap-1 max-w-[200px]">
                        {summary.weakSkillsIdentified.map((sk) => (
                          <span
                            key={sk}
                            className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-rose-500/10 text-rose-300 border border-rose-500/20"
                          >
                            {sk}
                          </span>
                        ))}
                      </div>
                    ) : summary ? (
                      <span className="text-emerald-400 text-[11px] font-mono">None flagged</span>
                    ) : (
                      <span className="text-[#9b9e9b] text-[11px]">—</span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <button
                      type="button"
                      data-testid={`view-debrief-${asmt.id}`}
                      onClick={() => onSelectAssessment(asmt)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-white/10 hover:border-[#c0a77e]/40 bg-white/5 hover:bg-[#c0a77e]/10 text-xs text-[#f0ece2] hover:text-[#c0a77e] transition-all cursor-pointer"
                    >
                      <span>Debrief</span>
                      <ArrowRight size={12} />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};


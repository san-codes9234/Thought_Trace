/**
 * Thought Trace — Pedagogical Purpose Badge Utilities
 *
 * Provides visual badge classifications for daily agenda tasks in the preparation plan.
 */

export function getPedagogicalPurposeBadge(purpose?: string | null): { label: string; badgeClass: string } | null {
  if (!purpose || typeof purpose !== 'string' || !purpose.trim()) {
    return null;
  }
  const normalized = purpose.trim();
  switch (normalized) {
    case 'Spaced Review & Retention':
      return {
        label: 'Spaced Review & Retention',
        badgeClass: 'bg-purple-500/10 text-purple-300 border-purple-500/30',
      };
    case 'Core Practice':
      return {
        label: 'Core Practice',
        badgeClass: 'bg-sky-500/10 text-sky-300 border-sky-500/30',
      };
    case 'Diagnostic Exploration':
      return {
        label: 'Diagnostic Exploration',
        badgeClass: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
      };
    default:
      return {
        label: normalized,
        badgeClass: 'bg-white/5 text-[#c0a77e] border-white/10',
      };
  }
}

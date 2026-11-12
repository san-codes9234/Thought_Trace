import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Search,
  RefreshCw,
  AlertCircle,
  FolderOpen,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from 'lucide-react';
import type { Problem, ProblemDifficulty, ProblemStatus } from '../types/problem';
import { apiClient, ApiError } from '../lib/apiClient';
import { SEED_SKILLS } from '../data/skills';
import { ProblemCard } from './ProblemCard';
import { ProblemDetailModal } from './ProblemDetailModal';

interface ProblemCatalogProps {
  onStartAttempt?: (problem: Problem) => void;
  activeProblemId?: string | null;
  isStartingAttempt?: boolean;
}

export const ProblemCatalog: React.FC<ProblemCatalogProps> = ({
  onStartAttempt,
  activeProblemId: activeSessionProblemId,
  isStartingAttempt,
}) => {
  // Query parameters state
  const [selectedDifficulty, setSelectedDifficulty] = useState<ProblemDifficulty | ''>('');
  const [selectedSkillId, setSelectedSkillId] = useState<string>('');
  const [selectedStatus, setSelectedStatus] = useState<ProblemStatus | ''>('');
  const [limit, setLimit] = useState<number>(6);
  const [offset, setOffset] = useState<number>(0);

  // Client-side text filter over catalog problems
  const [clientSearch, setClientSearch] = useState<string>('');
  const [searchOffset, setSearchOffset] = useState<number>(0);

  // Catalog data state
  const [problems, setProblems] = useState<Problem[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Complete problem pool for active filters (used when searching across entire catalog)
  const [allFilterProblems, setAllFilterProblems] = useState<Problem[] | null>(null);
  const [isSearchingPoolLoading, setIsSearchingPoolLoading] = useState<boolean>(false);

  // Selected problem for detail modal
  const [activeProblemId, setActiveProblemId] = useState<string | null>(null);

  // Race condition & stale response tracking
  const requestIdRef = useRef<number>(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  const fetchProblems = useCallback(async () => {
    // Abort previous in-flight request if any
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const currentReqId = ++requestIdRef.current;
    setIsLoading(true);
    setError(null);

    try {
      const response = await apiClient.getProblems(
        {
          difficulty: selectedDifficulty || undefined,
          skillId: selectedSkillId || undefined,
          status: selectedStatus || undefined,
          limit,
          offset,
        },
        { signal: controller.signal }
      );

      // Only update state if this is still the newest request
      if (currentReqId === requestIdRef.current) {
        setProblems(response.items);
        setTotal(response.total);
        setIsLoading(false);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 0 && err.title === 'Request Aborted') {
        // Discard aborted request quietly
        return;
      }

      if (currentReqId === requestIdRef.current) {
        // Critical: Do NOT fall back to local seed data!
        setProblems([]);
        setTotal(0);
        if (err instanceof ApiError) {
          setError(
            err.detail || err.title || 'Problem catalog service is currently unavailable.'
          );
        } else {
          setError('Network communication failure while loading problems.');
        }
        setIsLoading(false);
      }
    }
  }, [selectedDifficulty, selectedSkillId, selectedStatus, limit, offset]);

  useEffect(() => {
    fetchProblems();

    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [fetchProblems]);

  const isSearchActive = clientSearch.trim().length > 0;

  // Fetch full problem pool matching active filters when search is active and catalog is paginated
  useEffect(() => {
    if (!isSearchActive || isLoading || error) return;
    if (total <= problems.length) return;
    if (allFilterProblems !== null) return;

    let isCancelled = false;
    const controller = new AbortController();

    async function loadAllFilterProblems() {
      setIsSearchingPoolLoading(true);
      try {
        let collected: Problem[] = [];
        let curOffset = 0;
        const fetchLimit = 50;

        while (true) {
          const resp = await apiClient.getProblems(
            {
              difficulty: selectedDifficulty || undefined,
              skillId: selectedSkillId || undefined,
              status: selectedStatus || undefined,
              limit: fetchLimit,
              offset: curOffset,
            },
            { signal: controller.signal }
          );

          if (isCancelled) return;
          collected = [...collected, ...resp.items];

          if (collected.length >= resp.total || resp.items.length === 0) {
            break;
          }
          curOffset += resp.items.length;
        }

        if (!isCancelled) {
          const unique = Array.from(new Map(collected.map((p) => [p.id, p])).values());
          setAllFilterProblems(unique);
        }
      } catch (err) {
        if (err instanceof ApiError && err.status === 0 && err.title === 'Request Aborted') {
          return;
        }
      } finally {
        if (!isCancelled) {
          setIsSearchingPoolLoading(false);
        }
      }
    }

    loadAllFilterProblems();

    return () => {
      isCancelled = true;
      controller.abort();
    };
  }, [
    isSearchActive,
    isLoading,
    error,
    total,
    problems.length,
    allFilterProblems,
    selectedDifficulty,
    selectedSkillId,
    selectedStatus,
  ]);

  // Handle filter changes (resets pagination to first page and clears full pool cache)
  const handleDifficultyChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setSelectedDifficulty(e.target.value as ProblemDifficulty | '');
    setOffset(0);
    setSearchOffset(0);
    setAllFilterProblems(null);
  };

  const handleSkillChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setSelectedSkillId(e.target.value);
    setOffset(0);
    setSearchOffset(0);
    setAllFilterProblems(null);
  };

  const handleStatusChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setSelectedStatus(e.target.value as ProblemStatus | '');
    setOffset(0);
    setSearchOffset(0);
    setAllFilterProblems(null);
  };

  const handleLimitChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setLimit(Number(e.target.value));
    setOffset(0);
    setSearchOffset(0);
  };

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setClientSearch(e.target.value);
    setSearchOffset(0);
  };

  const handleResetFilters = () => {
    const isChanging =
      selectedDifficulty !== '' ||
      selectedSkillId !== '' ||
      selectedStatus !== '' ||
      clientSearch !== '' ||
      offset !== 0 ||
      searchOffset !== 0;

    setSelectedDifficulty('');
    setSelectedSkillId('');
    setSelectedStatus('');
    setClientSearch('');
    setOffset(0);
    setSearchOffset(0);
    setAllFilterProblems(null);

    if (!isChanging) {
      fetchProblems();
    }
  };

  // Active searchable problem pool
  const activePool: Problem[] = allFilterProblems ?? problems;

  // Global search filtering across all matching catalog items with deduplication
  const uniqueMatching: Problem[] = React.useMemo(() => {
    if (!isSearchActive) return problems;

    const q = clientSearch.toLowerCase().trim();
    const matches = activePool.filter((p) => {
      return (
        p.title.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        p.summary.toLowerCase().includes(q)
      );
    });

    const seen = new Set<string>();
    const result: Problem[] = [];
    for (const p of matches) {
      if (!seen.has(p.id)) {
        seen.add(p.id);
        result.push(p);
      }
    }
    return result;
  }, [isSearchActive, clientSearch, activePool, problems]);

  // Displayed problems based on whether search is active
  const displayedProblems: Problem[] = isSearchActive
    ? uniqueMatching.slice(searchOffset, searchOffset + limit)
    : problems;

  // Effective pagination counts
  const effectiveTotal = isSearchActive ? uniqueMatching.length : total;
  const effectiveOffset = isSearchActive ? searchOffset : offset;
  const currentPage = Math.floor(effectiveOffset / limit) + 1;
  const totalPages = Math.max(1, Math.ceil(effectiveTotal / limit));
  const hasPrev = effectiveOffset > 0;
  const hasNext = effectiveOffset + limit < effectiveTotal;

  const handlePrevPage = () => {
    if (!hasPrev) return;
    if (isSearchActive) {
      setSearchOffset((prev) => Math.max(0, prev - limit));
    } else {
      setOffset((prev) => Math.max(0, prev - limit));
    }
  };

  const handleNextPage = () => {
    if (!hasNext) return;
    if (isSearchActive) {
      setSearchOffset((prev) => prev + limit);
    } else {
      setOffset((prev) => prev + limit);
    }
  };

  return (
    <section aria-labelledby="problem-catalog-heading" className="w-full space-y-6">
      {/* Catalog Title & Description */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-white/10">
        <div>
          <p className="eyebrow">
            Curated Practice Catalog <span className="eyebrow-line" />
          </p>
          <h2
            id="problem-catalog-heading"
            className="text-2xl md:text-3xl font-serif text-[#f0ece2]"
          >
            Problem Catalog
          </h2>
          <p className="text-xs text-[#9b9e9b] mt-1 max-w-xl">
            Live catalog fetched directly from the Thought Trace backend. Filter by algorithmic difficulty and mapped knowledge components.
          </p>
        </div>

        {/* Total Count Badge */}
        {!isLoading && !error && (
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono text-[#c0a77e] bg-[#c0a77e]/10 px-3 py-1.5 rounded-lg border border-[#c0a77e]/20">
              Total Catalog: {total} {total === 1 ? 'problem' : 'problems'}
            </span>
          </div>
        )}
      </div>

      {/* Filter and Control Bar */}
      <div className="p-4 rounded-xl border border-white/10 bg-[#121517] shadow-md space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Difficulty Filter */}
          <div className="space-y-1">
            <label
              htmlFor="difficulty-filter"
              className="text-[11px] font-mono text-[#9b9e9b] uppercase tracking-wider block"
            >
              Difficulty
            </label>
            <select
              id="difficulty-filter"
              aria-label="Filter by difficulty"
              value={selectedDifficulty}
              onChange={handleDifficultyChange}
              className="w-full bg-[#0a0c0d] border border-white/15 rounded-lg px-3 py-2 text-xs text-[#f0ece2] shadow-amber-inset focus:border-[#c0a77e] focus:ring-1 focus:ring-[#c66a27]/30 focus:outline-none transition-all"
            >
              <option value="">All Difficulties</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
              <option value="beginner">Beginner</option>
              <option value="expert">Expert</option>
            </select>
          </div>

          {/* Skill / Knowledge Component Filter */}
          <div className="space-y-1">
            <label
              htmlFor="skill-filter"
              className="text-[11px] font-mono text-[#9b9e9b] uppercase tracking-wider block"
            >
              Knowledge Component
            </label>
            <select
              id="skill-filter"
              aria-label="Filter by mapped skill"
              value={selectedSkillId}
              onChange={handleSkillChange}
              className="w-full bg-[#0a0c0d] border border-white/15 rounded-lg px-3 py-2 text-xs text-[#f0ece2] shadow-amber-inset focus:border-[#c0a77e] focus:ring-1 focus:ring-[#c66a27]/30 focus:outline-none transition-all"
            >
              <option value="">All Knowledge Components</option>
              {SEED_SKILLS.map((skill) => (
                <option key={skill.id} value={skill.id}>
                  {skill.name}
                </option>
              ))}
            </select>
          </div>

          {/* Status Filter */}
          <div className="space-y-1">
            <label
              htmlFor="status-filter"
              className="text-[11px] font-mono text-[#9b9e9b] uppercase tracking-wider block"
            >
              Lifecycle Status
            </label>
            <select
              id="status-filter"
              aria-label="Filter by lifecycle status"
              value={selectedStatus}
              onChange={handleStatusChange}
              className="w-full bg-[#0a0c0d] border border-white/15 rounded-lg px-3 py-2 text-xs text-[#f0ece2] shadow-amber-inset focus:border-[#c0a77e] focus:ring-1 focus:ring-[#c66a27]/30 focus:outline-none transition-all"
            >
              <option value="">All Statuses</option>
              <option value="active">Active</option>
              <option value="retired">Retired</option>
            </select>
          </div>

          {/* Page Size */}
          <div className="space-y-1">
            <label
              htmlFor="limit-filter"
              className="text-[11px] font-mono text-[#9b9e9b] uppercase tracking-wider block"
            >
              Page Size
            </label>
            <select
              id="limit-filter"
              aria-label="Items per page"
              value={limit}
              onChange={handleLimitChange}
              className="w-full bg-[#0a0c0d] border border-white/15 rounded-lg px-3 py-2 text-xs text-[#f0ece2] shadow-amber-inset focus:border-[#c0a77e] focus:ring-1 focus:ring-[#c66a27]/30 focus:outline-none transition-all"
            >
              <option value={6}>6 per page</option>
              <option value={10}>10 per page</option>
              <option value={20}>20 per page</option>
            </select>
          </div>
        </div>

        {/* Client-side search and Reset actions */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2 border-t border-white/5">
          <div className="relative flex-1 max-w-md">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6d726e]"
            />
            <input
              type="text"
              id="client-search-input"
              value={clientSearch}
              onChange={handleSearchChange}
              placeholder="Search problems... (Filter loaded problems on this page)"
              aria-label="Filter visible problems on this page"
              className="w-full bg-[#0a0c0d] border border-white/15 rounded-lg pl-9 pr-3 py-1.5 text-xs text-[#f0ece2] placeholder-[#6d726e] shadow-amber-inset focus:border-[#c0a77e] focus:ring-1 focus:ring-[#c66a27]/30 focus:outline-none transition-all"
            />
          </div>

          <div className="flex items-center gap-2">
            {(selectedDifficulty || selectedSkillId || selectedStatus || clientSearch) && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-[#9b9e9b] hover:text-[#f0ece2] hover:bg-white/5 border border-white/10 transition-colors cursor-pointer"
                aria-label="Reset all filters"
              >
                <RotateCcw size={13} />
                Reset filters
              </button>
            )}

            <button
              type="button"
              onClick={fetchProblems}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#161a1d] hover:bg-[#1f2428] text-[#f0ece2] border border-white/10 hover:border-[#c0a77e]/40 transition-all cursor-pointer disabled:opacity-50 shadow-sm active:translate-y-0.5"
              aria-label="Refresh problem catalog"
            >
              <RefreshCw size={13} className={isLoading ? 'animate-spin' : ''} />
              Refresh
            </button>
          </div>
        </div>

        {isSearchActive && (
          <p className="text-[11px] font-mono text-[#c0a77e]">
            * Global catalog search: {uniqueMatching.length}{' '}
            {uniqueMatching.length === 1 ? 'problem' : 'problems'} found across catalog
            {isSearchingPoolLoading ? ' (loading catalog...)' : ''}.
          </p>
        )}
      </div>

      {/* Loading State */}
      {isLoading && (
        <div
          data-testid="catalog-loading"
          aria-live="polite"
          className="py-16 text-center space-y-3 p-8 rounded-xl border border-white/10 bg-[#121517]"
        >
          <RefreshCw size={28} className="animate-spin text-[#c0a77e] mx-auto" />
          <h3 className="text-base font-medium text-[#f0ece2]">
            Loading Curated Problems
          </h3>
          <p className="text-xs text-[#9b9e9b] max-w-sm mx-auto">
            Retrieving live problem catalog and pedagogical knowledge component mappings from backend API...
          </p>
        </div>
      )}

      {/* Error State — Explicit & Non-fallback */}
      {error && !isLoading && (
        <div
          data-testid="catalog-error"
          role="alert"
          className="py-12 px-6 rounded-xl border border-rose-500/20 bg-rose-500/5 text-center space-y-4"
        >
          <div className="w-12 h-12 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-400 mx-auto flex items-center justify-center">
            <AlertCircle size={24} />
          </div>
          <div>
            <h3 className="text-base font-semibold text-[#f0ece2] mb-1">
              Catalog Service Unavailable
            </h3>
            <p className="text-xs text-[#9b9e9b] max-w-md mx-auto">
              {error}
            </p>
          </div>
          <button
            type="button"
            onClick={fetchProblems}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-[#c0a77e] text-[#0a0c0d] hover:bg-[#d4bc94] transition-colors cursor-pointer"
          >
            <RefreshCw size={13} />
            Retry Request
          </button>
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !error && problems.length === 0 && (
        <div
          data-testid="catalog-empty"
          className="py-16 px-6 rounded-xl border border-white/10 bg-[#121517] text-center space-y-4"
        >
          <div className="w-12 h-12 rounded-full bg-white/5 border border-white/10 text-[#9b9e9b] mx-auto flex items-center justify-center">
            <FolderOpen size={22} />
          </div>
          <div>
            <h3 className="text-base font-semibold text-[#f0ece2] mb-1">
              No Problems Found
            </h3>
            <p className="text-xs text-[#9b9e9b] max-w-md mx-auto">
              No curated problems matched your current filter selection. Try selecting a different difficulty or knowledge component.
            </p>
          </div>
          <button
            type="button"
            onClick={handleResetFilters}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-white/5 hover:bg-white/10 text-[#f0ece2] border border-white/10 transition-colors cursor-pointer"
          >
            <RotateCcw size={13} />
            Clear All Filters
          </button>
        </div>
      )}

      {/* Empty State after Search */}
      {!isLoading && !error && !isSearchingPoolLoading && isSearchActive && uniqueMatching.length === 0 && (
        <div
          data-testid="catalog-search-empty"
          className="py-12 px-6 rounded-xl border border-white/10 bg-[#121517] text-center space-y-3"
        >
          <p className="text-sm text-[#f0ece2]">
            No problems match &quot;{clientSearch}&quot; in the catalog.
          </p>
          <button
            type="button"
            onClick={() => setClientSearch('')}
            className="text-xs text-[#c0a77e] hover:underline cursor-pointer"
          >
            Clear search term
          </button>
        </div>
      )}

      {/* Successful Problem Results Grid */}
      {!isLoading && !error && displayedProblems.length > 0 && (
        <div
          data-testid="problem-grid"
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
        >
          {displayedProblems.map((problem) => (
            <ProblemCard
              key={problem.id}
              problem={problem}
              onSelect={(p) => setActiveProblemId(p.id)}
              onStartAttempt={onStartAttempt}
              isCurrentActive={activeSessionProblemId === problem.id}
              isStartingAttempt={isStartingAttempt}
            />
          ))}
        </div>
      )}

      {/* Pagination Controls */}
      {!isLoading && !error && effectiveTotal > 0 && (
        <nav
          aria-label="Problem catalog pagination"
          className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-white/10"
        >
          <div data-testid="pagination-info" className="text-xs font-mono text-[#9b9e9b]">
            Showing{' '}
            <span className="text-[#f0ece2]">
              {effectiveTotal === 0 ? 0 : effectiveOffset + 1}
            </span>{' '}
            to{' '}
            <span className="text-[#f0ece2]">
              {Math.min(effectiveOffset + limit, effectiveTotal)}
            </span>{' '}
            of <span className="text-[#f0ece2]">{effectiveTotal}</span> problems
            {isSearchActive && total > 0 && (
              <span className="text-[#c0a77e] ml-1.5 font-sans text-[11px]">
                (filtered from {total})
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrevPage}
              disabled={!hasPrev}
              aria-label="Previous page"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#161a1d] hover:bg-[#1f2428] text-[#f0ece2] border border-white/10 hover:border-[#c0a77e]/40 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm active:translate-y-0.5"
            >
              <ChevronLeft size={14} />
              Previous
            </button>

            <span className="text-xs font-mono text-[#9b9e9b] px-2">
              Page {currentPage} of {totalPages}
            </span>

            <button
              type="button"
              onClick={handleNextPage}
              disabled={!hasNext}
              aria-label="Next page"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#161a1d] hover:bg-[#1f2428] text-[#f0ece2] border border-white/10 hover:border-[#c0a77e]/40 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm active:translate-y-0.5"
            >
              Next
              <ChevronRight size={14} />
            </button>
          </div>
        </nav>
      )}

      {/* Problem Detail Modal */}
      {activeProblemId && (
        <ProblemDetailModal
          problemId={activeProblemId}
          onClose={() => setActiveProblemId(null)}
          onStartAttempt={onStartAttempt}
          isCurrentActive={activeSessionProblemId === activeProblemId}
          isStartingAttempt={isStartingAttempt}
        />
      )}
    </section>
  );
};

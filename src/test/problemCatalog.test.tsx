import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ProblemCatalog } from '../components/ProblemCatalog';
import { apiClient, ApiError } from '../lib/apiClient';
import type { Problem } from '../types/problem';

const mockProblems: Problem[] = [
  {
    id: 'prob_two_sum',
    title: 'Two Sum',
    summary: 'Identify the indices of two array elements that sum up to a specific target value.',
    platform: 'leetcode',
    externalUrl: 'https://leetcode.com/problems/two-sum/',
    difficulty: 'easy',
    normalizedDifficulty: 1.5,
    prerequisiteSkillIds: [],
    supportedLanguages: ['python', 'typescript', 'java'],
    isUrlVerified: false,
    isDevelopmentSeed: true,
    status: 'active',
    createdAt: '2026-10-12T00:00:00Z',
    skillMappings: [
      {
        problemId: 'prob_two_sum',
        skillId: 'skill_arrays_hashing',
        relationship: 'primary',
        weight: 0.8,
        provenance: 'expert_curated',
      },
      {
        problemId: 'prob_two_sum',
        skillId: 'skill_two_pointers',
        relationship: 'secondary',
        weight: 0.2,
        provenance: 'expert_curated',
      },
    ],
  },
  {
    id: 'prob_valid_palindrome',
    title: 'Valid Palindrome',
    summary: 'Determine whether a string reads identically forwards and backwards after normalizing alphanumeric characters.',
    platform: 'leetcode',
    externalUrl: 'https://leetcode.com/problems/valid-palindrome/',
    difficulty: 'easy',
    normalizedDifficulty: 1.3,
    prerequisiteSkillIds: [],
    supportedLanguages: ['python', 'typescript'],
    isUrlVerified: false,
    isDevelopmentSeed: true,
    status: 'active',
    createdAt: '2026-10-12T00:00:00Z',
    skillMappings: [
      {
        problemId: 'prob_valid_palindrome',
        skillId: 'skill_two_pointers',
        relationship: 'primary',
        weight: 0.9,
        provenance: 'expert_curated',
      },
    ],
  },
  {
    id: 'prob_three_sum',
    title: '3Sum',
    summary: 'Find all unique triplets in an array whose values sum to zero.',
    platform: 'leetcode',
    externalUrl: 'https://leetcode.com/problems/3sum/',
    difficulty: 'medium',
    normalizedDifficulty: 2.8,
    prerequisiteSkillIds: ['skill_two_pointers'],
    supportedLanguages: ['python', 'cpp', 'java'],
    isUrlVerified: true,
    isDevelopmentSeed: true,
    status: 'active',
    createdAt: '2026-10-12T00:00:00Z',
    skillMappings: [
      {
        problemId: 'prob_three_sum',
        skillId: 'skill_two_pointers',
        relationship: 'primary',
        weight: 0.7,
        provenance: 'expert_curated',
      },
    ],
  },
];

describe('ProblemCatalog Component', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders loading state initially while fetching catalog', async () => {
    // Return an unresolved promise to check loading state
    vi.spyOn(apiClient, 'getProblems').mockImplementation(
      () => new Promise(() => {})
    );

    render(<ProblemCatalog />);

    expect(screen.getByTestId('catalog-loading')).toBeInTheDocument();
    expect(screen.getByText(/Loading Curated Problems/i)).toBeInTheDocument();
  });

  it('renders problem catalog successfully with metadata and badges', async () => {
    vi.spyOn(apiClient, 'getProblems').mockResolvedValue({
      items: mockProblems,
      total: 3,
      limit: 6,
      offset: 0,
    });

    render(<ProblemCatalog />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 2, name: /Problem Catalog/i })).toBeInTheDocument();
      expect(screen.getByText('Two Sum')).toBeInTheDocument();
      expect(screen.getByText('Valid Palindrome')).toBeInTheDocument();
      expect(screen.getByText('3Sum')).toBeInTheDocument();
    });

    // Check metadata badges
    expect(screen.getByText('Total Catalog: 3 problems')).toBeInTheDocument();
    expect(screen.getByText('Score: 1.5/5.0')).toBeInTheDocument();
    expect(screen.getAllByText('LeetCode').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Arrays & Hash-Map Lookups').length).toBeGreaterThan(0);
    expect(screen.getByText('80%')).toBeInTheDocument();
  });

  it('filters catalog by difficulty level and resets offset to 0', async () => {
    const getProblemsSpy = vi.spyOn(apiClient, 'getProblems')
      .mockResolvedValueOnce({
        items: mockProblems,
        total: 3,
        limit: 6,
        offset: 0,
      })
      .mockResolvedValueOnce({
        items: [mockProblems[2]],
        total: 1,
        limit: 6,
        offset: 0,
      });

    render(<ProblemCatalog />);

    await waitFor(() => {
      expect(screen.getByText('Two Sum')).toBeInTheDocument();
    });

    const difficultySelect = screen.getByLabelText(/Filter by difficulty/i);
    fireEvent.change(difficultySelect, { target: { value: 'medium' } });

    await waitFor(() => {
      expect(getProblemsSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          difficulty: 'medium',
          offset: 0,
        }),
        expect.any(Object)
      );
    });
  });

  it('filters catalog by knowledge component (skillId) and resets offset', async () => {
    const getProblemsSpy = vi.spyOn(apiClient, 'getProblems')
      .mockResolvedValueOnce({
        items: mockProblems,
        total: 3,
        limit: 6,
        offset: 0,
      })
      .mockResolvedValueOnce({
        items: [mockProblems[1], mockProblems[2]],
        total: 2,
        limit: 6,
        offset: 0,
      });

    render(<ProblemCatalog />);

    await waitFor(() => {
      expect(screen.getByText('Two Sum')).toBeInTheDocument();
    });

    const skillSelect = screen.getByLabelText(/Filter by mapped skill/i);
    fireEvent.change(skillSelect, { target: { value: 'skill_two_pointers' } });

    await waitFor(() => {
      expect(getProblemsSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          skillId: 'skill_two_pointers',
          offset: 0,
        }),
        expect.any(Object)
      );
    });
  });

  it('handles pagination navigation and disables buttons appropriately', async () => {
    const getProblemsSpy = vi.spyOn(apiClient, 'getProblems')
      .mockResolvedValueOnce({
        items: mockProblems,
        total: 15,
        limit: 6,
        offset: 0,
      })
      .mockResolvedValueOnce({
        items: mockProblems,
        total: 15,
        limit: 6,
        offset: 6,
      });

    render(<ProblemCatalog />);

    await waitFor(() => {
      expect(screen.getByTestId('pagination-info')).toHaveTextContent('Showing 1 to 6 of 15 problems');
      expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();
    });

    const prevButton = screen.getByRole('button', { name: /Previous page/i });
    const nextButton = screen.getByRole('button', { name: /Next page/i });

    expect(prevButton).toBeDisabled();
    expect(nextButton).not.toBeDisabled();

    fireEvent.click(nextButton);

    await waitFor(() => {
      expect(getProblemsSpy).toHaveBeenCalledWith(
        expect.objectContaining({ offset: 6 }),
        expect.any(Object)
      );
      expect(screen.getByTestId('pagination-info')).toHaveTextContent('Showing 7 to 12 of 15 problems');
      expect(screen.getByText('Page 2 of 3')).toBeInTheDocument();
    });
  });

  it('renders empty state when no problems match and allows filter reset', async () => {
    const getProblemsSpy = vi.spyOn(apiClient, 'getProblems')
      .mockResolvedValueOnce({
        items: [],
        total: 0,
        limit: 6,
        offset: 0,
      })
      .mockResolvedValueOnce({
        items: mockProblems,
        total: 3,
        limit: 6,
        offset: 0,
      });

    render(<ProblemCatalog />);

    await waitFor(() => {
      expect(screen.getByTestId('catalog-empty')).toBeInTheDocument();
      expect(screen.getByText('No Problems Found')).toBeInTheDocument();
    });

    const clearButton = screen.getByRole('button', { name: /Clear All Filters/i });
    fireEvent.click(clearButton);

    await waitFor(() => {
      expect(getProblemsSpy).toHaveBeenCalledTimes(2);
    });
  });

  it('displays API error state and DOES NOT silently fall back to seed data', async () => {
    vi.spyOn(apiClient, 'getProblems').mockRejectedValue(
      new ApiError({
        status: 503,
        title: 'Service Unavailable',
        detail: 'Catalog database backend is temporarily unreachable.',
      })
    );

    render(<ProblemCatalog />);

    await waitFor(() => {
      expect(screen.getByTestId('catalog-error')).toBeInTheDocument();
      expect(screen.getByText('Catalog database backend is temporarily unreachable.')).toBeInTheDocument();
    });

    // Ensure NO seed problems are rendered silently
    expect(screen.queryByText('Two Sum')).not.toBeInTheDocument();
    expect(screen.queryByText('Valid Palindrome')).not.toBeInTheDocument();
    expect(screen.queryByText('3Sum')).not.toBeInTheDocument();
  });

  it('allows user to retry after recoverable API failure', async () => {
    const getProblemsSpy = vi.spyOn(apiClient, 'getProblems')
      .mockRejectedValueOnce(
        new ApiError({
          status: 0,
          title: 'Network Error',
          detail: 'Failed to communicate with the server.',
        })
      )
      .mockResolvedValueOnce({
        items: mockProblems,
        total: 3,
        limit: 6,
        offset: 0,
      });

    render(<ProblemCatalog />);

    await waitFor(() => {
      expect(screen.getByTestId('catalog-error')).toBeInTheDocument();
    });

    const retryButton = screen.getByRole('button', { name: /Retry Request/i });
    fireEvent.click(retryButton);

    await waitFor(() => {
      expect(screen.getByText('Two Sum')).toBeInTheDocument();
      expect(getProblemsSpy).toHaveBeenCalledTimes(2);
    });
  });

  it('filters visible items on the current page via client search', async () => {
    vi.spyOn(apiClient, 'getProblems').mockResolvedValue({
      items: mockProblems,
      total: 3,
      limit: 6,
      offset: 0,
    });

    render(<ProblemCatalog />);

    await waitFor(() => {
      expect(screen.getByText('Two Sum')).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText(/Filter loaded problems on this page/i);
    fireEvent.change(searchInput, { target: { value: 'palindrome' } });

    expect(screen.getByText('Valid Palindrome')).toBeInTheDocument();
    expect(screen.queryByText('Two Sum')).not.toBeInTheDocument();
    expect(screen.queryByText('3Sum')).not.toBeInTheDocument();
  });

  it('opens and displays problem detail modal with unverified URL warning', async () => {
    vi.spyOn(apiClient, 'getProblems').mockResolvedValue({
      items: [mockProblems[0]], // Two Sum has isUrlVerified: false
      total: 1,
      limit: 6,
      offset: 0,
    });

    vi.spyOn(apiClient, 'getProblem').mockResolvedValue(mockProblems[0]);

    render(<ProblemCatalog />);

    await waitFor(() => {
      expect(screen.getByText('Two Sum')).toBeInTheDocument();
    });

    const detailsButton = screen.getByRole('button', { name: /View details for Two Sum/i });
    fireEvent.click(detailsButton);

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 2, name: 'Two Sum' })).toBeInTheDocument();
      expect(screen.getByText('Catalog Identifier: prob_two_sum')).toBeInTheDocument();
      expect(screen.getByText(/Unverified External Link/i)).toBeInTheDocument();
      expect(screen.getByText(/Automated verification checks were blocked/i)).toBeInTheDocument();
    });

    // Check external URL attributes
    const externalLink = screen.getByRole('link', { name: /https:\/\/leetcode\.com\/problems\/two-sum\//i });
    expect(externalLink).toHaveAttribute('href', 'https://leetcode.com/problems/two-sum/');
    expect(externalLink).toHaveAttribute('target', '_blank');
    expect(externalLink).toHaveAttribute('rel', 'noopener noreferrer');

    // Close modal via Escape key
    fireEvent.keyDown(window, { key: 'Escape' });

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('displays verified URL status in modal when problem URL is verified', async () => {
    vi.spyOn(apiClient, 'getProblems').mockResolvedValue({
      items: [mockProblems[2]], // 3Sum has isUrlVerified: true
      total: 1,
      limit: 6,
      offset: 0,
    });

    vi.spyOn(apiClient, 'getProblem').mockResolvedValue(mockProblems[2]);

    render(<ProblemCatalog />);

    await waitFor(() => {
      expect(screen.getByText('3Sum')).toBeInTheDocument();
    });

    const detailsButton = screen.getByRole('button', { name: /View details for 3Sum/i });
    fireEvent.click(detailsButton);

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByText('URL Verified')).toBeInTheDocument();
    });
  });

  it('discards out-of-order responses to protect against race conditions', async () => {
    let resolveFirstRequest!: (val: unknown) => void;
    const firstRequestPromise = new Promise((resolve) => {
      resolveFirstRequest = resolve;
    });

    let resolveSecondRequest!: (val: unknown) => void;
    const secondRequestPromise = new Promise((resolve) => {
      resolveSecondRequest = resolve;
    });

    const getProblemsSpy = vi.spyOn(apiClient, 'getProblems');
    getProblemsSpy.mockReturnValueOnce(firstRequestPromise as never);
    getProblemsSpy.mockReturnValueOnce(secondRequestPromise as never);

    render(<ProblemCatalog />);

    // Fast user interaction triggers second request
    const difficultySelect = screen.getByLabelText(/Filter by difficulty/i);
    fireEvent.change(difficultySelect, { target: { value: 'medium' } });

    // Resolve second request first (with medium problems)
    resolveSecondRequest({
      items: [mockProblems[2]],
      total: 1,
      limit: 6,
      offset: 0,
    });

    await waitFor(() => {
      expect(screen.getByText('3Sum')).toBeInTheDocument();
    });

    // Now resolve the older, first request (with easy problems)
    resolveFirstRequest({
      items: [mockProblems[0]],
      total: 1,
      limit: 6,
      offset: 0,
    });

    // Wait a tick and verify 3Sum remains, and Two Sum did NOT overwrite newer state
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.getByText('3Sum')).toBeInTheDocument();
    expect(screen.queryByText('Two Sum')).not.toBeInTheDocument();
  });

  describe('Global Problem Catalog Search (Phase 12B)', () => {
    const extendedCatalog: Problem[] = [
      ...mockProblems, // 0: Two Sum, 1: Valid Palindrome, 2: 3Sum
      {
        id: 'prob_invert_binary_tree',
        title: 'Invert Binary Tree',
        summary: 'Invert a binary tree so that left and right children are swapped.',
        platform: 'leetcode',
        externalUrl: 'https://leetcode.com/problems/invert-binary-tree/',
        difficulty: 'easy',
        normalizedDifficulty: 1.2,
        prerequisiteSkillIds: [],
        supportedLanguages: ['python'],
        isUrlVerified: true,
        isDevelopmentSeed: true,
        status: 'active',
        createdAt: '2026-10-12T00:00:00Z',
        skillMappings: [
          {
            problemId: 'prob_invert_binary_tree',
            skillId: 'skill_trees',
            relationship: 'primary',
            weight: 1.0,
            provenance: 'expert_curated',
          },
        ],
      },
      {
        id: 'prob_lru_cache',
        title: 'LRU Cache',
        summary: 'Design a data structure that follows Least Recently Used cache constraints.',
        platform: 'leetcode',
        externalUrl: 'https://leetcode.com/problems/lru-cache/',
        difficulty: 'medium',
        normalizedDifficulty: 3.2,
        prerequisiteSkillIds: [],
        supportedLanguages: ['python', 'java'],
        isUrlVerified: true,
        isDevelopmentSeed: true,
        status: 'active',
        createdAt: '2026-10-12T00:00:00Z',
        skillMappings: [
          {
            problemId: 'prob_lru_cache',
            skillId: 'skill_linked_lists',
            relationship: 'primary',
            weight: 0.9,
            provenance: 'expert_curated',
          },
        ],
      },
      {
        id: 'prob_binary_search',
        title: 'Binary Search',
        summary: 'Search a sorted array in logarithmic time complexity.',
        platform: 'leetcode',
        externalUrl: 'https://leetcode.com/problems/binary-search/',
        difficulty: 'easy',
        normalizedDifficulty: 1.4,
        prerequisiteSkillIds: [],
        supportedLanguages: ['python'],
        isUrlVerified: true,
        isDevelopmentSeed: true,
        status: 'active',
        createdAt: '2026-10-12T00:00:00Z',
        skillMappings: [
          {
            problemId: 'prob_binary_search',
            skillId: 'skill_binary_search',
            relationship: 'primary',
            weight: 1.0,
            provenance: 'expert_curated',
          },
        ],
      },
      // Problem #7 — on page 2 when page limit is 6
      {
        id: 'prob_search_rotated_array',
        title: 'Search in Rotated Sorted Array',
        summary: 'Find target integer within an array sorted in ascending order then rotated at an unknown pivot.',
        platform: 'leetcode',
        externalUrl: 'https://leetcode.com/problems/search-in-rotated-sorted-array/',
        difficulty: 'medium',
        normalizedDifficulty: 3.0,
        prerequisiteSkillIds: ['skill_binary_search'],
        supportedLanguages: ['python', 'typescript'],
        isUrlVerified: true,
        isDevelopmentSeed: true,
        status: 'active',
        createdAt: '2026-10-12T00:00:00Z',
        skillMappings: [
          {
            problemId: 'prob_search_rotated_array',
            skillId: 'skill_binary_search',
            relationship: 'primary',
            weight: 0.9,
            provenance: 'expert_curated',
          },
        ],
      },
      // Problem #8 — on page 2 when page limit is 6
      {
        id: 'prob_trapping_rain_water',
        title: 'Trapping Rain Water',
        summary: 'Compute how much water an elevation map can trap after raining.',
        platform: 'leetcode',
        externalUrl: 'https://leetcode.com/problems/trapping-rain-water/',
        difficulty: 'hard',
        normalizedDifficulty: 4.2,
        prerequisiteSkillIds: ['skill_two_pointers'],
        supportedLanguages: ['python'],
        isUrlVerified: true,
        isDevelopmentSeed: true,
        status: 'active',
        createdAt: '2026-10-12T00:00:00Z',
        skillMappings: [
          {
            problemId: 'prob_trapping_rain_water',
            skillId: 'skill_two_pointers',
            relationship: 'primary',
            weight: 0.8,
            provenance: 'expert_curated',
          },
        ],
      },
    ];

    it('discovers a problem located on page 2 from page 1 through global catalog search', async () => {
      vi.spyOn(apiClient, 'getProblems').mockImplementation(async (params) => {
        const offset = params?.offset ?? 0;
        const limit = params?.limit ?? 6;
        return {
          items: extendedCatalog.slice(offset, offset + limit),
          total: extendedCatalog.length, // 8 items total
          limit,
          offset,
        };
      });

      render(<ProblemCatalog />);

      // On initial load (page 1), first 6 problems appear, page 2 item does not
      await waitFor(() => {
        expect(screen.getByText('Two Sum')).toBeInTheDocument();
        expect(screen.getByText('Binary Search')).toBeInTheDocument();
      });
      expect(screen.queryByText('Search in Rotated Sorted Array')).not.toBeInTheDocument();

      // Search for the problem located on page 2
      const searchInput = screen.getByRole('textbox', { name: /Filter visible problems on this page/i });
      fireEvent.change(searchInput, { target: { value: 'Rotated' } });

      // Page 2 problem is discovered and rendered on the active view
      await waitFor(() => {
        expect(screen.getByText('Search in Rotated Sorted Array')).toBeInTheDocument();
      });

      // Problems that do not match are filtered out
      expect(screen.queryByText('Two Sum')).not.toBeInTheDocument();
      expect(screen.queryByText('Binary Search')).not.toBeInTheDocument();

      // Filtered pagination info indicates filtered status
      expect(screen.getByTestId('pagination-info')).toHaveTextContent('Showing 1 to 1 of 1 problems');
      expect(screen.getByText(/(filtered from 8)/i)).toBeInTheDocument();
    });

    it('performs case-insensitive search matching across title, identifier, and summary', async () => {
      vi.spyOn(apiClient, 'getProblems').mockImplementation(async (params) => {
        const offset = params?.offset ?? 0;
        const limit = params?.limit ?? 6;
        return {
          items: extendedCatalog.slice(offset, offset + limit),
          total: extendedCatalog.length,
          limit,
          offset,
        };
      });

      render(<ProblemCatalog />);

      await waitFor(() => {
        expect(screen.getByText('Two Sum')).toBeInTheDocument();
      });

      const searchInput = screen.getByRole('textbox', { name: /Filter visible problems on this page/i });

      // Case-insensitive title match: "rOtAtEd"
      fireEvent.change(searchInput, { target: { value: 'rOtAtEd' } });
      await waitFor(() => {
        expect(screen.getByText('Search in Rotated Sorted Array')).toBeInTheDocument();
      });

      // Identifier match: "prob_search_rotated_array"
      fireEvent.change(searchInput, { target: { value: 'prob_search_rotated' } });
      await waitFor(() => {
        expect(screen.getByText('Search in Rotated Sorted Array')).toBeInTheDocument();
      });

      // Summary text match: "unknown pivot"
      fireEvent.change(searchInput, { target: { value: 'unknown pivot' } });
      await waitFor(() => {
        expect(screen.getByText('Search in Rotated Sorted Array')).toBeInTheDocument();
      });
    });

    it('combines global search with difficulty and skill filters', async () => {
      vi.spyOn(apiClient, 'getProblems').mockImplementation(async (params) => {
        let filtered = extendedCatalog;
        if (params?.difficulty) {
          filtered = filtered.filter((p) => p.difficulty === params.difficulty);
        }
        if (params?.skillId) {
          filtered = filtered.filter((p) =>
            p.skillMappings.some((m) => m.skillId === params.skillId)
          );
        }
        const offset = params?.offset ?? 0;
        const limit = params?.limit ?? 6;
        return {
          items: filtered.slice(offset, offset + limit),
          total: filtered.length,
          limit,
          offset,
        };
      });

      render(<ProblemCatalog />);

      await waitFor(() => {
        expect(screen.getByText('Two Sum')).toBeInTheDocument();
      });

      // Select "hard" difficulty filter
      const difficultySelect = screen.getByLabelText(/Filter by difficulty/i);
      fireEvent.change(difficultySelect, { target: { value: 'hard' } });

      await waitFor(() => {
        expect(screen.getByText('Trapping Rain Water')).toBeInTheDocument();
      });

      // Search for "water" while difficulty is "hard" -> matches
      const searchInput = screen.getByRole('textbox', { name: /Filter visible problems on this page/i });
      fireEvent.change(searchInput, { target: { value: 'water' } });

      await waitFor(() => {
        expect(screen.getByText('Trapping Rain Water')).toBeInTheDocument();
      });

      // Change difficulty to "easy" while search term "water" is still active -> no match
      fireEvent.change(difficultySelect, { target: { value: 'easy' } });

      await waitFor(() => {
        expect(screen.getByTestId('catalog-search-empty')).toBeInTheDocument();
        expect(screen.getByText(/No problems match "water" in the catalog/i)).toBeInTheDocument();
      });
    });

    it('paginates across search results when matching problems exceed page size', async () => {
      // 8 matching problems with page size = 6
      const eightMatchingProblems: Problem[] = Array.from({ length: 8 }, (_, idx) => ({
        id: `prob_search_test_${idx}`,
        title: `Search Target Problem ${idx + 1}`,
        summary: `Summary containing target keyword algorithmic problem ${idx + 1}`,
        platform: 'leetcode',
        externalUrl: 'https://leetcode.com',
        difficulty: 'medium',
        normalizedDifficulty: 2.0,
        prerequisiteSkillIds: [],
        supportedLanguages: ['python'],
        isUrlVerified: true,
        isDevelopmentSeed: true,
        status: 'active',
        createdAt: '2026-10-12T00:00:00Z',
        skillMappings: [],
      }));

      vi.spyOn(apiClient, 'getProblems').mockImplementation(async (params) => {
        const offset = params?.offset ?? 0;
        const limit = params?.limit ?? 6;
        return {
          items: eightMatchingProblems.slice(offset, offset + limit),
          total: eightMatchingProblems.length,
          limit,
          offset,
        };
      });

      render(<ProblemCatalog />);

      await waitFor(() => {
        expect(screen.getByText('Search Target Problem 1')).toBeInTheDocument();
      });

      // Search for "Target"
      const searchInput = screen.getByRole('textbox', { name: /Filter visible problems on this page/i });
      fireEvent.change(searchInput, { target: { value: 'Target' } });

      // Page 1 of filtered results: shows 1 to 6 of 8
      await waitFor(() => {
        expect(screen.getByTestId('pagination-info')).toHaveTextContent('Showing 1 to 6 of 8 problems');
        expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();
        expect(screen.getByText('Search Target Problem 1')).toBeInTheDocument();
        expect(screen.getByText('Search Target Problem 6')).toBeInTheDocument();
      });
      expect(screen.queryByText('Search Target Problem 7')).not.toBeInTheDocument();

      const nextButton = screen.getByRole('button', { name: /Next page/i });
      const prevButton = screen.getByRole('button', { name: /Previous page/i });

      expect(prevButton).toBeDisabled();
      expect(nextButton).not.toBeDisabled();

      // Navigate to page 2 of search results
      fireEvent.click(nextButton);

      await waitFor(() => {
        expect(screen.getByTestId('pagination-info')).toHaveTextContent('Showing 7 to 8 of 8 problems');
        expect(screen.getByText('Page 2 of 2')).toBeInTheDocument();
        expect(screen.getByText('Search Target Problem 7')).toBeInTheDocument();
        expect(screen.getByText('Search Target Problem 8')).toBeInTheDocument();
      });
      expect(screen.queryByText('Search Target Problem 1')).not.toBeInTheDocument();

      expect(prevButton).not.toBeDisabled();
      expect(nextButton).toBeDisabled();

      // Navigate back to page 1
      fireEvent.click(prevButton);

      await waitFor(() => {
        expect(screen.getByTestId('pagination-info')).toHaveTextContent('Showing 1 to 6 of 8 problems');
        expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();
      });
    });

    it('renders empty search state and restores unfiltered catalog when search is cleared', async () => {
      vi.spyOn(apiClient, 'getProblems').mockResolvedValue({
        items: mockProblems,
        total: mockProblems.length,
        limit: 6,
        offset: 0,
      });

      render(<ProblemCatalog />);

      await waitFor(() => {
        expect(screen.getByText('Two Sum')).toBeInTheDocument();
      });

      const searchInput = screen.getByRole('textbox', { name: /Filter visible problems on this page/i });

      // Enter search term that matches nothing
      fireEvent.change(searchInput, { target: { value: 'nonexistent_query_xyz' } });

      await waitFor(() => {
        expect(screen.getByTestId('catalog-search-empty')).toBeInTheDocument();
        expect(screen.getByText(/No problems match "nonexistent_query_xyz" in the catalog/i)).toBeInTheDocument();
      });
      expect(screen.queryByText('Two Sum')).not.toBeInTheDocument();

      // Click "Clear search term" button
      const clearSearchBtn = screen.getByRole('button', { name: /Clear search term/i });
      fireEvent.click(clearSearchBtn);

      // Unfiltered catalog is immediately restored
      await waitFor(() => {
        expect(screen.getByText('Two Sum')).toBeInTheDocument();
        expect(screen.getByText('Valid Palindrome')).toBeInTheDocument();
        expect(screen.queryByTestId('catalog-search-empty')).not.toBeInTheDocument();
      });
    });
  });
});

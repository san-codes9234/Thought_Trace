/**
 * Thought Trace — Frontend API Client Tests (Phase 5.3C)
 *
 * Verifies:
 * 1. URL construction, base URL normalization, and query parameter handling.
 * 2. Public vs authenticated request segregation (Bearer token attachment).
 * 3. Token retrieval and unauthenticated request rejection.
 * 4. Successful JSON serialization, parsing, and empty 204 handling.
 * 5. RFC 7807 problem details parsing (401, 403, 404, 422, 429, 500, 503).
 * 6. Non-JSON / malformed server responses.
 * 7. Network failures and AbortError handling.
 * 8. Absence of token/secret leakage in error details.
 * 9. Strict absence of automatic mutation retries.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  ApiClient,
  ApiError,
  resolveApiBaseUrl,
  buildUrl,
} from '../lib/apiClient';

describe('API Client Configuration & URL Construction', () => {
  const originalEnv = { ...import.meta.env };

  afterEach(() => {
    Object.assign(import.meta.env, originalEnv);
  });

  it('resolves valid API base URL and trims trailing slashes', () => {
    expect(resolveApiBaseUrl('http://localhost:8000/api/v1/')).toBe(
      'http://localhost:8000/api/v1'
    );
    expect(resolveApiBaseUrl('http://localhost:8000/api/v1///')).toBe(
      'http://localhost:8000/api/v1'
    );
  });

  it('throws ApiError when API base URL is missing or empty', () => {
    expect(() => resolveApiBaseUrl('')).toThrow(ApiError);
    expect(() => resolveApiBaseUrl('   ')).toThrow(ApiError);

    try {
      resolveApiBaseUrl('');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
      const apiErr = err as ApiError;
      expect(apiErr.status).toBe(0);
      expect(apiErr.title).toBe('Configuration Error');
      expect(apiErr.detail).toContain('API base URL is not configured');
    }
  });

  it('throws ApiError when API base URL contains placeholder text', () => {
    expect(() => resolveApiBaseUrl('http://placeholder.api/v1')).toThrow(
      'API base URL contains a placeholder'
    );
  });

  it('buildUrl handles query parameters and ignores undefined/null values', () => {
    const url = buildUrl('http://localhost:8000/api/v1', '/problems', {
      difficulty: 'easy',
      skillId: 'skill_two_pointers',
      limit: 20,
      offset: 0,
      ignoredUndefined: undefined,
      ignoredNull: null,
      ignoredEmpty: '',
    });

    expect(url).toBe(
      'http://localhost:8000/api/v1/problems?difficulty=easy&skillId=skill_two_pointers&limit=20&offset=0'
    );
  });

  it('buildUrl formats paths without duplicating slashes', () => {
    const url1 = buildUrl('http://localhost:8000/api/v1', 'problems');
    const url2 = buildUrl('http://localhost:8000/api/v1', '/problems');
    expect(url1).toBe('http://localhost:8000/api/v1/problems');
    expect(url2).toBe('http://localhost:8000/api/v1/problems');
  });
});

describe('Public Problem Catalog Endpoints', () => {
  let mockFetch: ReturnType<typeof vi.fn>;
  let client: ApiClient;

  beforeEach(() => {
    mockFetch = vi.fn();
    vi.stubGlobal('fetch', mockFetch);
    client = new ApiClient({
      baseUrl: 'http://localhost:8000/api/v1',
      tokenProvider: vi.fn().mockResolvedValue('mock_secret_token_123'),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('getProblems executes GET /problems without attaching Authorization token', async () => {
    const mockCatalogResponse = {
      items: [
        {
          id: 'prob_two_sum',
          title: 'Two Sum',
          difficulty: 'easy',
        },
      ],
      total: 1,
      limit: 20,
      offset: 0,
    };

    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () => JSON.stringify(mockCatalogResponse),
    });

    const response = await client.getProblems({ difficulty: 'easy', limit: 10 });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = mockFetch.mock.calls[0];

    expect(calledUrl).toBe('http://localhost:8000/api/v1/problems?difficulty=easy&limit=10');
    expect(calledInit.method).toBe('GET');
    expect(calledInit.headers['Accept']).toBe('application/json');
    // Critical: public requests must NEVER include Authorization header
    expect(calledInit.headers['Authorization']).toBeUndefined();
    expect(response.total).toBe(1);
    expect(response.items[0].id).toBe('prob_two_sum');
  });

  it('getProblem executes GET /problems/{id} publicly', async () => {
    const mockProblem = {
      id: 'prob_two_sum',
      title: 'Two Sum',
      platform: 'leetcode',
    };

    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () => JSON.stringify(mockProblem),
    });

    const problem = await client.getProblem('prob_two_sum');

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = mockFetch.mock.calls[0];

    expect(calledUrl).toBe('http://localhost:8000/api/v1/problems/prob_two_sum');
    expect(calledInit.headers['Authorization']).toBeUndefined();
    expect(problem.id).toBe('prob_two_sum');
  });
});

describe('Authenticated Student Attempt Endpoints', () => {
  let mockFetch: ReturnType<typeof vi.fn>;
  let mockTokenProvider: ReturnType<typeof vi.fn>;
  let client: ApiClient;

  beforeEach(() => {
    mockFetch = vi.fn();
    vi.stubGlobal('fetch', mockFetch);
    mockTokenProvider = vi.fn().mockResolvedValue('valid_firebase_id_token_xyz');
    client = new ApiClient({
      baseUrl: 'http://localhost:8000/api/v1',
      tokenProvider: mockTokenProvider,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('createAttempt sends POST /attempts with Bearer token and JSON body', async () => {
    const mockCreated = {
      id: 'att_2026_abc123',
      studentId: 'usr_student_alpha',
      problemId: 'prob_two_sum',
      status: 'in_progress',
    };

    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 201,
      text: async () => JSON.stringify(mockCreated),
    });

    const result = await client.createAttempt({
      problemId: 'prob_two_sum',
      assessmentProfileId: 'prof_general',
    });

    expect(mockTokenProvider).toHaveBeenCalledTimes(1);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const [calledUrl, calledInit] = mockFetch.mock.calls[0];
    expect(calledUrl).toBe('http://localhost:8000/api/v1/attempts');
    expect(calledInit.method).toBe('POST');
    expect(calledInit.headers['Authorization']).toBe('Bearer valid_firebase_id_token_xyz');
    expect(calledInit.headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(calledInit.body)).toEqual({
      problemId: 'prob_two_sum',
      assessmentProfileId: 'prof_general',
    });
    expect(result.id).toBe('att_2026_abc123');
  });

  it('updateAttempt sends PATCH /attempts/{id} with Bearer token and body', async () => {
    const mockUpdated = {
      id: 'att_2026_abc123',
      status: 'completed',
      outcome: 'accepted',
      elapsedTimeSeconds: 450,
    };

    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () => JSON.stringify(mockUpdated),
    });

    const result = await client.updateAttempt('att_2026_abc123', {
      status: 'completed',
      outcome: 'accepted',
      elapsedTimeSeconds: 450,
    });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = mockFetch.mock.calls[0];
    expect(calledUrl).toBe('http://localhost:8000/api/v1/attempts/att_2026_abc123');
    expect(calledInit.method).toBe('PATCH');
    expect(calledInit.headers['Authorization']).toBe('Bearer valid_firebase_id_token_xyz');
    expect(result.status).toBe('completed');
  });

  it('listAttempts sends GET /attempts with Bearer token and query parameters', async () => {
    const mockList = {
      items: [],
      total: 0,
      limit: 20,
      offset: 0,
    };

    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () => JSON.stringify(mockList),
    });

    const result = await client.listAttempts({ problemId: 'prob_two_sum', status: 'completed' });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = mockFetch.mock.calls[0];
    expect(calledUrl).toBe(
      'http://localhost:8000/api/v1/attempts?problemId=prob_two_sum&status=completed'
    );
    expect(calledInit.headers['Authorization']).toBe('Bearer valid_firebase_id_token_xyz');
    expect(result.total).toBe(0);
  });

  it('getAttempt sends GET /attempts/{id} with Bearer token', async () => {
    const mockAttempt = {
      id: 'att_123',
      studentId: 'usr_student_alpha',
    };

    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () => JSON.stringify(mockAttempt),
    });

    const result = await client.getAttempt('att_123');

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = mockFetch.mock.calls[0];
    expect(calledUrl).toBe('http://localhost:8000/api/v1/attempts/att_123');
    expect(calledInit.headers['Authorization']).toBe('Bearer valid_firebase_id_token_xyz');
    expect(result.id).toBe('att_123');
  });

  it('rejects authenticated requests when no Firebase token is available', async () => {
    mockTokenProvider.mockResolvedValueOnce(null);

    await expect(
      client.createAttempt({ problemId: 'prob_two_sum' })
    ).rejects.toThrow(ApiError);

    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('handles token retrieval rejection gracefully', async () => {
    mockTokenProvider.mockRejectedValueOnce(new Error('Firebase token network error'));

    await expect(
      client.createAttempt({ problemId: 'prob_two_sum' })
    ).rejects.toThrow('Failed to retrieve authentication token');

    expect(mockFetch).not.toHaveBeenCalled();
  });
});

describe('RFC 7807 Error Handling & HTTP Statuses', () => {
  let mockFetch: ReturnType<typeof vi.fn>;
  let client: ApiClient;

  beforeEach(() => {
    mockFetch = vi.fn();
    vi.stubGlobal('fetch', mockFetch);
    client = new ApiClient({
      baseUrl: 'http://localhost:8000/api/v1',
      tokenProvider: vi.fn().mockResolvedValue('test_token'),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('parses 401 Unauthorized RFC 7807 problem details', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 401,
      statusText: 'Unauthorized',
      json: async () => ({
        type: 'https://thoughttrace.dev/errors/401',
        title: 'Missing Authorization header',
        status: 401,
        detail: 'Missing Authorization header',
      }),
    });

    try {
      await client.getAttempt('att_123');
      expect.fail('Should have thrown ApiError');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
      const apiErr = err as ApiError;
      expect(apiErr.status).toBe(401);
      expect(apiErr.detail).toBe('Missing Authorization header');
      expect(apiErr.type).toBe('https://thoughttrace.dev/errors/401');
    }
  });

  it('parses 404 Not Found RFC 7807 response', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 404,
      statusText: 'Not Found',
      json: async () => ({
        type: 'https://thoughttrace.dev/errors/404',
        title: 'Attempt not found',
        status: 404,
        detail: "Attempt 'att_999' not found",
      }),
    });

    try {
      await client.getAttempt('att_999');
      expect.fail('Should have thrown ApiError');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
      const apiErr = err as ApiError;
      expect(apiErr.status).toBe(404);
      expect(apiErr.detail).toBe("Attempt 'att_999' not found");
    }
  });

  it('parses 422 Unprocessable Content with field-level validation errors', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 422,
      statusText: 'Unprocessable Entity',
      json: async () => ({
        type: 'https://thoughttrace.dev/errors/validation-error',
        title: 'Unprocessable Entity',
        status: 422,
        detail: 'Request payload failed schema validation',
        errors: [
          {
            field: 'activeTimeSeconds',
            message: 'activeTimeSeconds cannot exceed elapsedTimeSeconds',
          },
        ],
      }),
    });

    try {
      await client.updateAttempt('att_123', { activeTimeSeconds: 500, elapsedTimeSeconds: 100 });
      expect.fail('Should have thrown ApiError');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
      const apiErr = err as ApiError;
      expect(apiErr.status).toBe(422);
      expect(apiErr.title).toBe('Unprocessable Entity');
      expect(apiErr.validationErrors).toBeDefined();
      expect(apiErr.validationErrors?.length).toBe(1);
      expect(apiErr.validationErrors?.[0].field).toBe('activeTimeSeconds');
      expect(apiErr.validationErrors?.[0].message).toContain('cannot exceed');
    }
  });

  it('parses 503 Service Unavailable RFC 7807 response', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 503,
      statusText: 'Service Unavailable',
      json: async () => ({
        type: 'https://thoughttrace.dev/errors/503',
        title: 'Database persistence service is currently unavailable',
        status: 503,
        detail: 'Database persistence service is currently unavailable',
      }),
    });

    try {
      await client.createAttempt({ problemId: 'prob_two_sum' });
      expect.fail('Should have thrown ApiError');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
      const apiErr = err as ApiError;
      expect(apiErr.status).toBe(503);
      expect(apiErr.detail).toContain('Database persistence service is currently unavailable');
    }
  });

  it('handles non-JSON error responses (e.g., HTML from proxy/gateway) gracefully', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 502,
      statusText: 'Bad Gateway',
      json: async () => {
        throw new Error('Unexpected token < in JSON at position 0');
      },
    });

    try {
      await client.getProblem('prob_two_sum');
      expect.fail('Should have thrown ApiError');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
      const apiErr = err as ApiError;
      expect(apiErr.status).toBe(502);
      expect(apiErr.title).toBe('Bad Gateway');
      expect(apiErr.detail).toBe('Bad Gateway');
    }
  });

  it('handles 204 No Content empty response safely', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 204,
      statusText: 'No Content',
      text: async () => '',
    });

    const res = await client.request('/attempts/att_123', 'DELETE');
    expect(res).toBeUndefined();
  });

  it('detects malformed JSON on 200 response and returns ApiError', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () => '<html>Not JSON</html>',
    });

    try {
      await client.getProblem('prob_two_sum');
      expect.fail('Should have thrown ApiError');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
      const apiErr = err as ApiError;
      expect(apiErr.title).toBe('Malformed Response');
      expect(apiErr.detail).toContain('Server returned a success status but response body was not valid JSON');
    }
  });

  it('converts network failures (fetch TypeError) to ApiError without leaking credentials', async () => {
    mockFetch.mockRejectedValueOnce(new TypeError('Failed to fetch'));

    try {
      await client.createAttempt({ problemId: 'prob_two_sum' });
      expect.fail('Should have thrown ApiError');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
      const apiErr = err as ApiError;
      expect(apiErr.status).toBe(0);
      expect(apiErr.title).toBe('Network Error');
      expect(apiErr.detail).toContain('Failed to communicate with the server');
      // Must not leak token strings or internal tracebacks
      expect(apiErr.detail).not.toContain('test_token');
    }
  });

  it('converts AbortError to ApiError', async () => {
    const abortError = new DOMException('The user aborted a request.', 'AbortError');
    mockFetch.mockRejectedValueOnce(abortError);

    try {
      await client.getProblem('prob_two_sum');
      expect.fail('Should have thrown ApiError');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
      const apiErr = err as ApiError;
      expect(apiErr.status).toBe(0);
      expect(apiErr.title).toBe('Request Aborted');
    }
  });

  it('never automatically retries or replays failed mutations', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 500,
      statusText: 'Internal Server Error',
      json: async () => ({
        status: 500,
        title: 'Internal Server Error',
        detail: 'An unexpected server error occurred.',
      }),
    });

    try {
      await client.createAttempt({ problemId: 'prob_two_sum' });
    } catch {
      // Expected failure
    }

    // Must be called exactly once; mutations must NOT be replayed automatically
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('getMyKnowledgeStates makes authenticated GET request to /knowledge/me without client-supplied identity', async () => {
    const mockResponse = {
      studentId: 'usr_student_alpha',
      states: [],
    };

    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () => JSON.stringify(mockResponse),
    });

    const result = await client.getMyKnowledgeStates();

    expect(result).toEqual(mockResponse);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const [calledUrl, calledInit] = mockFetch.mock.calls[0];
    expect(calledUrl).toBe('http://localhost:8000/api/v1/knowledge/me');
    expect(calledInit.method).toBe('GET');
    expect(calledInit.headers.Authorization).toBe('Bearer test_token');
    expect(calledInit.body).toBeUndefined();
    // Verify no student UID or student ID is present in URL search params
    expect(new URL(calledUrl).search).toBe('');
  });

  it('getMyRecommendations makes authenticated GET request to /recommendations with Bearer token', async () => {
    const mockRecs = {
      items: [
        {
          id: 'rec_1001',
          studentId: 'usr_student_alpha',
          problemId: 'prob_two_sum',
          assessmentProfileId: 'profile_default',
          reasonCodes: ['diagnostic_baseline'],
          targetSkillIds: ['skill_arrays_hashing'],
          rationale: 'Build baseline for arrays.',
          priorityScore: 85.0,
          status: 'pending',
          createdAt: '2026-10-16T12:00:00Z',
          actedAt: null,
        },
      ],
      total: 1,
    };

    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () => JSON.stringify(mockRecs),
    });

    const result = await client.getMyRecommendations();

    expect(result).toEqual(mockRecs);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const [calledUrl, calledInit] = mockFetch.mock.calls[0];
    expect(calledUrl).toBe('http://localhost:8000/api/v1/recommendations');
    expect(calledInit.method).toBe('GET');
    expect(calledInit.headers.Authorization).toBe('Bearer test_token');
    expect(calledInit.body).toBeUndefined();
    expect(new URL(calledUrl).search).toBe('');
  });

  it('getMyRecommendations appends valid limit query parameter without client-supplied student identity', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ items: [], total: 0 }),
    });

    const result = await client.getMyRecommendations({ limit: 10 });

    expect(result.items).toHaveLength(0);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const [calledUrl, calledInit] = mockFetch.mock.calls[0];
    const urlObj = new URL(calledUrl);
    expect(urlObj.pathname).toBe('/api/v1/recommendations');
    expect(urlObj.searchParams.get('limit')).toBe('10');
    expect(urlObj.searchParams.get('studentId')).toBeNull();
    expect(urlObj.searchParams.get('userId')).toBeNull();
    expect(calledInit.headers.Authorization).toBe('Bearer test_token');
  });

  it('getCompanies executes public GET /companies without Authorization header', async () => {
    const mockCompanies = {
      items: [
        {
          id: 'comp_amazon',
          displayName: 'Amazon Technical Screen',
          tier: 'tier_enterprise',
          confidence: 'public_docs_verified',
          sourceCitation: 'Public syllabus',
          lastVerifiedAt: '2026-10-18T00:00:00Z',
          assessmentFormat: 'Online assessment followed by virtual loops',
          skillPriorityWeights: { skill_arrays_hashing: 1.2 },
          typicalDifficultyMix: { easy: 0.3, medium: 0.6, hard: 0.1 },
          limitationsDisclaimer: 'Public candidate guide syllabus.',
        },
      ],
      total: 1,
    };

    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () => JSON.stringify(mockCompanies),
    });

    const result = await client.getCompanies();

    expect(result).toEqual(mockCompanies);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const [calledUrl, calledInit] = mockFetch.mock.calls[0];
    expect(calledUrl).toBe('http://localhost:8000/api/v1/companies');
    expect(calledInit.method).toBe('GET');
    expect(calledInit.headers.Authorization).toBeUndefined();
  });

  it('getCompany executes public GET /companies/:id without Authorization header', async () => {
    const mockCompany = {
      id: 'comp_amazon',
      displayName: 'Amazon Technical Screen',
      tier: 'tier_enterprise',
      confidence: 'public_docs_verified',
      sourceCitation: 'Engineering guidelines',
      lastVerifiedAt: '2026-10-18T00:00:00Z',
      assessmentFormat: 'Live collaborative interview',
      skillPriorityWeights: { skill_trees_traversal: 1.3 },
      typicalDifficultyMix: { medium: 0.7, hard: 0.3 },
      limitationsDisclaimer: 'Engineering guidelines disclaimer.',
    };

    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () => JSON.stringify(mockCompany),
    });

    const result = await client.getCompany('comp_google');

    expect(result).toEqual(mockCompany);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const [calledUrl, calledInit] = mockFetch.mock.calls[0];
    expect(calledUrl).toBe('http://localhost:8000/api/v1/companies/comp_google');
    expect(calledInit.method).toBe('GET');
    expect(calledInit.headers.Authorization).toBeUndefined();
  });

  it('getMyGoal executes authenticated GET /goals/me with Bearer token', async () => {
    const mockGoal = {
      id: 'goal_001',
      studentId: 'usr_student_alpha',
      targetCompanyId: 'comp_amazon',
      targetRole: 'Software Engineer',
      assessmentType: 'online_assessment',
      deadlineDate: '2026-11-20',
      dailyStudyHours: 2.0,
      studyDaysPerWeek: 5,
      status: 'active',
      createdAt: '2026-10-18T10:00:00Z',
      updatedAt: '2026-10-18T10:00:00Z',
    };

    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () => JSON.stringify(mockGoal),
    });

    const result = await client.getMyGoal();

    expect(result).toEqual(mockGoal);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const [calledUrl, calledInit] = mockFetch.mock.calls[0];
    expect(calledUrl).toBe('http://localhost:8000/api/v1/goals/me');
    expect(calledInit.method).toBe('GET');
    expect(calledInit.headers.Authorization).toBe('Bearer test_token');
  });

  it('createOrUpdateGoal executes authenticated POST /goals/me with JSON payload', async () => {
    const payload = {
      targetCompanyId: 'comp_amazon',
      targetRole: 'Software Engineer',
      assessmentType: 'online_assessment' as const,
      deadlineDate: '2026-11-20',
      dailyStudyHours: 2.0,
      studyDaysPerWeek: 5,
    };

    const mockGoal = {
      id: 'goal_001',
      studentId: 'usr_student_alpha',
      ...payload,
      status: 'active' as const,
      createdAt: '2026-10-18T10:00:00Z',
      updatedAt: '2026-10-18T10:00:00Z',
    };

    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () => JSON.stringify(mockGoal),
    });

    const result = await client.createOrUpdateGoal(payload);

    expect(result).toEqual(mockGoal);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const [calledUrl, calledInit] = mockFetch.mock.calls[0];
    expect(calledUrl).toBe('http://localhost:8000/api/v1/goals/me');
    expect(calledInit.method).toBe('POST');
    expect(calledInit.headers.Authorization).toBe('Bearer test_token');
    expect(calledInit.headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(calledInit.body)).toEqual(payload);
  });

  it('getMyPreparationPlan executes authenticated GET /goals/me/plan with Bearer token', async () => {
    const mockPlan = {
      goalId: 'goal_001',
      studentId: 'usr_student_alpha',
      generatedAt: '2026-10-18T10:00:00Z',
      targetCompanyId: 'comp_amazon',
      targetCompanyName: 'Amazon Technical Screen',
      companyProfileStatus: 'verified',
      calendarDaysRemaining: 30,
      activeStudyDays: 22,
      totalStudyHoursAvailable: 44.0,
      estimatedHoursRequired: 38.0,
      feasibilityRatio: 1.16,
      feasibility: 'balanced_adequate',
      feasibilityNotice: 'Planned study hours match curriculum demands.',
      readiness: {
        curriculumCoverageRate: 0.45,
        foundationalMasteryRate: 0.60,
        scheduleAdherenceRate: 0.75,
        independentRetentionRate: null,
        preparationPlanProgress: 0.35,
        evidenceSummary: 'Based on 4 practice sessions.',
      },
      weeklyMilestones: [],
      dailyAgenda: [],
      catalogLimitations: [],
    };

    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () => JSON.stringify(mockPlan),
    });

    const result = await client.getMyPreparationPlan();

    expect(result).toEqual(mockPlan);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const [calledUrl, calledInit] = mockFetch.mock.calls[0];
    expect(calledUrl).toBe('http://localhost:8000/api/v1/goals/me/plan');
    expect(calledInit.method).toBe('GET');
    expect(calledInit.headers.Authorization).toBe('Bearer test_token');
  });

  it('startAssessment executes authenticated POST /assessments with Bearer token', async () => {
    const payload = {
      title: 'Mock Assessment',
      preset: 'standard_oa' as const,
      durationMinutes: 60,
      problemCount: 2,
    };
    const mockResponse = { id: 'asmt_123', status: 'in_progress' };

    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 201,
      text: async () => JSON.stringify(mockResponse),
    });

    const result = await client.startAssessment(payload);
    expect(result).toEqual(mockResponse);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const [calledUrl, calledInit] = mockFetch.mock.calls[0];
    expect(calledUrl).toBe('http://localhost:8000/api/v1/assessments');
    expect(calledInit.method).toBe('POST');
    expect(calledInit.headers.Authorization).toBe('Bearer test_token');
  });

  it('getActiveAssessment executes authenticated GET /assessments/active with Bearer token', async () => {
    const mockResponse = { id: 'asmt_123', status: 'in_progress' };

    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () => JSON.stringify(mockResponse),
    });

    const result = await client.getActiveAssessment();
    expect(result).toEqual(mockResponse);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const [calledUrl, calledInit] = mockFetch.mock.calls[0];
    expect(calledUrl).toBe('http://localhost:8000/api/v1/assessments/active');
    expect(calledInit.method).toBe('GET');
    expect(calledInit.headers.Authorization).toBe('Bearer test_token');
  });

  it('submitAssessmentProblem executes authenticated POST /assessments/:id/submit-problem', async () => {
    const submission = {
      problemId: 'prob_two_sum',
      outcome: 'accepted' as const,
      activeTimeSeconds: 600,
      confidenceRating: 4,
    };
    const mockResponse = { id: 'asmt_123', status: 'in_progress', submittedProblemIds: ['prob_two_sum'] };

    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () => JSON.stringify(mockResponse),
    });

    const result = await client.submitAssessmentProblem('asmt_123', submission);
    expect(result).toEqual(mockResponse);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const [calledUrl, calledInit] = mockFetch.mock.calls[0];
    expect(calledUrl).toBe('http://localhost:8000/api/v1/assessments/asmt_123/submit-problem');
    expect(calledInit.method).toBe('POST');
    expect(calledInit.headers.Authorization).toBe('Bearer test_token');
  });

  it('completeAssessment executes authenticated POST /assessments/:id/complete', async () => {
    const mockResponse = { id: 'asmt_123', status: 'completed' };

    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () => JSON.stringify(mockResponse),
    });

    const result = await client.completeAssessment('asmt_123');
    expect(result).toEqual(mockResponse);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const [calledUrl, calledInit] = mockFetch.mock.calls[0];
    expect(calledUrl).toBe('http://localhost:8000/api/v1/assessments/asmt_123/complete');
    expect(calledInit.method).toBe('POST');
  });

  it('abandonAssessment executes authenticated POST /assessments/:id/abandon', async () => {
    const mockResponse = { id: 'asmt_123', status: 'abandoned' };

    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () => JSON.stringify(mockResponse),
    });

    const result = await client.abandonAssessment('asmt_123');
    expect(result).toEqual(mockResponse);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const [calledUrl, calledInit] = mockFetch.mock.calls[0];
    expect(calledUrl).toBe('http://localhost:8000/api/v1/assessments/asmt_123/abandon');
    expect(calledInit.method).toBe('POST');
  });

  it('listAssessments executes authenticated GET /assessments with pagination query parameters', async () => {
    const mockResponse = { items: [], total: 0, offset: 0, limit: 10 };

    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () => JSON.stringify(mockResponse),
    });

    const result = await client.listAssessments({ limit: 10, offset: 0 });
    expect(result).toEqual(mockResponse);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const [calledUrl, calledInit] = mockFetch.mock.calls[0];
    expect(calledUrl).toContain('http://localhost:8000/api/v1/assessments?');
    expect(calledUrl).toContain('limit=10');
    expect(calledUrl).toContain('offset=0');
    expect(calledInit.method).toBe('GET');
    expect(calledInit.headers.Authorization).toBe('Bearer test_token');
  });
});

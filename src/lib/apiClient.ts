/**
 * Thought Trace — Secure Frontend API Client
 *
 * Provides a typed, robust client for communication with the FastAPI backend:
 * - Public catalog queries: GET /api/v1/problems, GET /api/v1/problems/{id}
 * - Authenticated student attempts: POST, PATCH, GET /api/v1/attempts, GET /api/v1/attempts/{id}
 * - Automated Firebase ID token retrieval and Bearer header attachment
 * - Standardized RFC 7807 problem details parsing
 * - Safe error handling preventing credential and token leakage
 * - Explicit configuration and network failure handling
 */
import { getIdToken } from '../services/auth';
import { validateApiBaseUrl } from '../utils/envValidation';
import type { Problem, ProblemDifficulty, ProblemStatus } from '../types/problem';
import type {
  Attempt,
  AttemptStatus,
  SubmissionOutcome,
  AIAssistanceLevel,
} from '../types/attempt';
import type { KnowledgeStateListResponse } from '../types/knowledge';
import type {
  RecommendationListResponse,
  RecommendationQueryParams,
} from '../types/recommendation';
import type {
  CompanyAssessmentProfile,
  CompanyProfileListResponse,
} from '../types/company';
import type {
  StudentPreparationGoal,
  StudentPreparationGoalCreatePayload,
  StudentPreparationPlan,
} from '../types/goal';
import type {
  AssessmentResponse,
  AssessmentCreatePayload,
  AssessmentProblemSubmission,
  AssessmentListResponse,
  AssessmentQueryParams,
} from '../types/assessment';

export interface ApiValidationError {
  field: string;
  message: string;
}

export interface ApiErrorInit {
  status: number;
  title: string;
  detail: string;
  type?: string;
  validationErrors?: ApiValidationError[];
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly title: string;
  public readonly detail: string;
  public readonly type: string;
  public readonly validationErrors?: ApiValidationError[];

  constructor(init: ApiErrorInit) {
    super(init.detail || init.title);
    this.name = 'ApiError';
    this.status = init.status;
    this.title = init.title;
    this.detail = init.detail;
    this.type = init.type || `https://thoughttrace.dev/errors/${init.status}`;
    this.validationErrors = init.validationErrors;

    // Maintain proper prototype chain for instanceof checks
    Object.setPrototypeOf(this, ApiError.prototype);
  }
}

export interface ProblemListResponse {
  items: Problem[];
  total: number;
  limit: number;
  offset: number;
}

export interface ProblemQueryParams {
  difficulty?: ProblemDifficulty;
  skillId?: string;
  status?: ProblemStatus;
  limit?: number;
  offset?: number;
}

export interface AttemptListResponse {
  items: Attempt[];
  total: number;
  limit: number;
  offset: number;
}

export interface AttemptQueryParams {
  problemId?: string;
  status?: AttemptStatus;
  limit?: number;
  offset?: number;
}

export interface AttemptCreatePayload {
  problemId: string;
  assessmentProfileId?: string;
}

export interface AttemptUpdatePayload {
  status?: AttemptStatus;
  outcome?: SubmissionOutcome;
  elapsedTimeSeconds?: number;
  activeTimeSeconds?: number;
  failedSubmissions?: number | null;
  confidenceRating?: number;
  perceivedDifficultyRating?: number;
  aiAssistanceLevel?: AIAssistanceLevel;
  aiAssistanceNotes?: string;
  studentNotes?: string;
}

export interface RequestOptions {
  requiresAuth?: boolean;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

function getHttpStatusTitle(status: number): string {
  switch (status) {
    case 400:
      return 'Bad Request';
    case 401:
      return 'Unauthorized';
    case 403:
      return 'Forbidden';
    case 404:
      return 'Not Found';
    case 422:
      return 'Unprocessable Content';
    case 429:
      return 'Too Many Requests';
    case 500:
      return 'Internal Server Error';
    case 502:
      return 'Bad Gateway';
    case 503:
      return 'Service Unavailable';
    case 504:
      return 'Gateway Timeout';
    default:
      return 'HTTP Error';
  }
}

/**
 * Normalizes the API base URL from configuration or environment.
 * Ensures absence of trailing slashes and validates non-empty configuration.
 */
export function resolveApiBaseUrl(customBaseUrl?: string): string {
  const envUrl = customBaseUrl !== undefined ? customBaseUrl : import.meta.env.VITE_API_BASE_URL;
  const mode = import.meta.env.MODE || (import.meta.env.PROD ? 'production' : 'development');

  const validation = validateApiBaseUrl(envUrl, mode);
  if (!validation.isValid) {
    throw new ApiError({
      status: 0,
      title: 'Configuration Error',
      detail: validation.error || 'API base URL is not configured. Please define VITE_API_BASE_URL in your environment.',
      type: 'https://thoughttrace.dev/errors/configuration-error',
    });
  }

  return envUrl!.trim().replace(/\/+$/, '');
}

/**
 * Safely constructs an absolute or normalized URL by appending path and query parameters.
 */
export function buildUrl(
  baseUrl: string,
  path: string,
  queryParams?: Record<string, unknown>
): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const fullPath = `${baseUrl}${cleanPath}`;

  // Use URL constructor with fallback origin for relative paths in browser/test
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'http://localhost';

  const url = new URL(fullPath, origin);

  if (queryParams) {
    Object.entries(queryParams).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.append(key, String(value));
      }
    });
  }

  // If baseUrl was absolute (starts with http:// or https://), return full URL
  if (baseUrl.startsWith('http://') || baseUrl.startsWith('https://')) {
    return url.toString();
  }

  // Otherwise return pathname + search
  return `${url.pathname}${url.search}`;
}

export interface ApiClientConfig {
  baseUrl?: string;
  tokenProvider?: () => Promise<string | null>;
}

export class ApiClient {
  private readonly customBaseUrl?: string;
  private readonly tokenProvider: () => Promise<string | null>;

  constructor(config?: ApiClientConfig) {
    this.customBaseUrl = config?.baseUrl;
    this.tokenProvider = config?.tokenProvider || getIdToken;
  }

  /**
   * Centralized HTTP request execution.
   */
  public async request<T>(
    path: string,
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    body?: unknown,
    options: RequestOptions = {},
    queryParams?: Record<string, unknown>
  ): Promise<T> {
    const baseUrl = resolveApiBaseUrl(this.customBaseUrl);
    const url = buildUrl(baseUrl, path, queryParams);

    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...options.headers,
    };

    // Attach Bearer token if request requires authentication
    if (options.requiresAuth) {
      let token: string | null = null;
      try {
        token = await this.tokenProvider();
      } catch {
        throw new ApiError({
          status: 401,
          title: 'Unauthorized',
          detail: 'Failed to retrieve authentication token.',
          type: 'https://thoughttrace.dev/errors/401',
        });
      }

      if (!token) {
        throw new ApiError({
          status: 401,
          title: 'Unauthorized',
          detail: 'Authentication required. No active session or token found.',
          type: 'https://thoughttrace.dev/errors/401',
        });
      }

      headers['Authorization'] = `Bearer ${token}`;
    }

    const init: RequestInit = {
      method,
      headers,
      signal: options.signal,
    };

    if (body !== undefined && method !== 'GET') {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }

    let response: Response;
    try {
      response = await fetch(url, init);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new ApiError({
          status: 0,
          title: 'Request Aborted',
          detail: 'The network request was cancelled.',
          type: 'https://thoughttrace.dev/errors/aborted',
        });
      }

      // Network unreachable, DNS failure, or connection refused
      throw new ApiError({
        status: 0,
        title: 'Network Error',
        detail: 'Failed to communicate with the server. Please check your network connection.',
        type: 'https://thoughttrace.dev/errors/network-error',
      });
    }

    // Handle successful responses
    if (response.ok) {
      if (response.status === 204) {
        return undefined as unknown as T;
      }

      const text = await response.text();
      if (!text || text.trim() === '') {
        return undefined as unknown as T;
      }

      try {
        return JSON.parse(text) as T;
      } catch {
        throw new ApiError({
          status: response.status,
          title: 'Malformed Response',
          detail: 'Server returned a success status but response body was not valid JSON.',
          type: 'https://thoughttrace.dev/errors/malformed-response',
        });
      }
    }

    // Handle error responses (parse RFC 7807 problem details if present)
    let errorJson: unknown = null;
    try {
      errorJson = await response.json();
    } catch {
      // Body is not JSON
    }

    if (errorJson && typeof errorJson === 'object') {
      const parsed = errorJson as {
        type?: string;
        title?: string;
        status?: number;
        detail?: string;
        errors?: ApiValidationError[];
      };

      throw new ApiError({
        status: parsed.status || response.status,
        title: parsed.title || getHttpStatusTitle(response.status),
        detail: parsed.detail || response.statusText || 'Request failed.',
        type: parsed.type,
        validationErrors: Array.isArray(parsed.errors) ? parsed.errors : undefined,
      });
    }

    throw new ApiError({
      status: response.status,
      title: getHttpStatusTitle(response.status),
      detail: response.statusText || `HTTP request failed with status ${response.status}`,
    });
  }

  // ============================================================================
  // Public Problem Catalog Endpoints
  // ============================================================================

  /**
   * Retrieve paginated problem catalog items with optional difficulty/skill filters.
   * Public endpoint: does not attach authentication headers.
   */
  public async getProblems(
    params?: ProblemQueryParams,
    options?: RequestOptions
  ): Promise<ProblemListResponse> {
    return this.request<ProblemListResponse>(
      '/problems',
      'GET',
      undefined,
      { ...options, requiresAuth: false },
      params as Record<string, unknown>
    );
  }

  /**
   * Retrieve metadata for an individual problem by ID.
   * Public endpoint.
   */
  public async getProblem(
    problemId: string,
    options?: RequestOptions
  ): Promise<Problem> {
    return this.request<Problem>(
      `/problems/${encodeURIComponent(problemId)}`,
      'GET',
      undefined,
      { ...options, requiresAuth: false }
    );
  }

  // ============================================================================
  // Authenticated Student Attempt Endpoints
  // ============================================================================

  /**
   * Initiate a new in-progress attempt session for the authenticated student.
   * Authenticated: requires valid Bearer token.
   */
  public async createAttempt(
    payload: AttemptCreatePayload,
    options?: RequestOptions
  ): Promise<Attempt> {
    return this.request<Attempt>(
      '/attempts',
      'POST',
      payload,
      { ...options, requiresAuth: true }
    );
  }

  /**
   * Update an existing attempt session (record elapsed time, ratings, or complete).
   * Authenticated: requires valid Bearer token.
   */
  public async updateAttempt(
    attemptId: string,
    payload: AttemptUpdatePayload,
    options?: RequestOptions
  ): Promise<Attempt> {
    return this.request<Attempt>(
      `/attempts/${encodeURIComponent(attemptId)}`,
      'PATCH',
      payload,
      { ...options, requiresAuth: true }
    );
  }

  /**
   * Retrieve paginated attempt history for the authenticated student.
   * Authenticated: queries are restricted to the verified student identity.
   */
  public async listAttempts(
    params?: AttemptQueryParams,
    options?: RequestOptions
  ): Promise<AttemptListResponse> {
    return this.request<AttemptListResponse>(
      '/attempts',
      'GET',
      undefined,
      { ...options, requiresAuth: true },
      params as Record<string, unknown>
    );
  }

  /**
   * Retrieve details of a single attempt session by ID.
   * Authenticated: returns 404 if attempt does not belong to the caller.
   */
  public async getAttempt(
    attemptId: string,
    options?: RequestOptions
  ): Promise<Attempt> {
    return this.request<Attempt>(
      `/attempts/${encodeURIComponent(attemptId)}`,
      'GET',
      undefined,
      { ...options, requiresAuth: true }
    );
  }

  // ============================================================================
  // Authenticated Student Knowledge State Endpoints
  // ============================================================================

  /**
   * Retrieve on-demand BKT knowledge states across all supported skills.
   * Authenticated: requires valid Bearer token; identity derived exclusively on backend.
   */
  public async getMyKnowledgeStates(
    options?: RequestOptions
  ): Promise<KnowledgeStateListResponse> {
    return this.request<KnowledgeStateListResponse>(
      '/knowledge/me',
      'GET',
      undefined,
      { ...options, requiresAuth: true }
    );
  }

  // ============================================================================
  // Authenticated Student Recommendation Endpoints
  // ============================================================================

  /**
   * Retrieve personalized practice recommendations for the authenticated student.
   * Authenticated: requires valid Bearer token; identity derived exclusively on backend.
   */
  public async getMyRecommendations(
    params?: RecommendationQueryParams,
    options?: RequestOptions
  ): Promise<RecommendationListResponse> {
    return this.request<RecommendationListResponse>(
      '/recommendations',
      'GET',
      undefined,
      { ...options, requiresAuth: true },
      params as Record<string, unknown>
    );
  }

  // ============================================================================
  // Company Assessment Profile Endpoints (Public)
  // ============================================================================

  /**
   * Retrieve list of curated company assessment profiles.
   * Public: unauthenticated or authenticated.
   */
  public async getCompanies(
    params?: Record<string, unknown>,
    options?: RequestOptions
  ): Promise<CompanyProfileListResponse> {
    return this.request<CompanyProfileListResponse>(
      '/companies',
      'GET',
      undefined,
      { ...options, requiresAuth: false },
      params
    );
  }

  /**
   * Retrieve a single company assessment profile by ID.
   * Public: unauthenticated or authenticated.
   */
  public async getCompany(
    companyId: string,
    options?: RequestOptions
  ): Promise<CompanyAssessmentProfile> {
    return this.request<CompanyAssessmentProfile>(
      `/companies/${encodeURIComponent(companyId)}`,
      'GET',
      undefined,
      { ...options, requiresAuth: false }
    );
  }

  // ============================================================================
  // Authenticated Student Preparation Goal Endpoints
  // ============================================================================

  /**
   * Retrieve active preparation goal for the authenticated student.
   * Authenticated: requires valid Bearer token. Returns 404 ApiError if no goal set.
   */
  public async getMyGoal(
    options?: RequestOptions
  ): Promise<StudentPreparationGoal> {
    return this.request<StudentPreparationGoal>(
      '/goals/me',
      'GET',
      undefined,
      { ...options, requiresAuth: true }
    );
  }

  /**
   * Create or update the preparation goal for the authenticated student.
   * Authenticated: requires valid Bearer token.
   */
  public async createOrUpdateGoal(
    payload: StudentPreparationGoalCreatePayload,
    options?: RequestOptions
  ): Promise<StudentPreparationGoal> {
    return this.request<StudentPreparationGoal>(
      '/goals/me',
      'POST',
      payload,
      { ...options, requiresAuth: true }
    );
  }

  /**
   * Retrieve deterministic, explainable preparation roadmap plan.
   * Authenticated: requires valid Bearer token. Returns 404 ApiError if no goal set.
   */
  public async getMyPreparationPlan(
    options?: RequestOptions
  ): Promise<StudentPreparationPlan> {
    return this.request<StudentPreparationPlan>(
      '/goals/me/plan',
      'GET',
      undefined,
      { ...options, requiresAuth: true }
    );
  }

  // ============================================================================
  // Timed Coding-Round Assessment Simulator Endpoints
  // ============================================================================

  /**
   * Start a new timed coding-round assessment session.
   * Authenticated: requires valid Bearer token.
   * Fails with 409 Conflict if student already has an active assessment.
   */
  public async startAssessment(
    payload: AssessmentCreatePayload,
    options?: RequestOptions
  ): Promise<AssessmentResponse> {
    return this.request<AssessmentResponse>(
      '/assessments',
      'POST',
      payload,
      { ...options, requiresAuth: true }
    );
  }

  /**
   * Retrieve currently active in-progress assessment session for student, if any.
   * Authenticated: requires valid Bearer token.
   * Fails with 404 Not Found if no assessment is currently in progress.
   */
  public async getActiveAssessment(
    options?: RequestOptions
  ): Promise<AssessmentResponse> {
    return this.request<AssessmentResponse>(
      '/assessments/active',
      'GET',
      undefined,
      { ...options, requiresAuth: true }
    );
  }

  /**
   * Retrieve a specific assessment session by its unique ID.
   * Authenticated: requires valid Bearer token.
   */
  public async getAssessment(
    id: string,
    options?: RequestOptions
  ): Promise<AssessmentResponse> {
    return this.request<AssessmentResponse>(
      `/assessments/${encodeURIComponent(id)}`,
      'GET',
      undefined,
      { ...options, requiresAuth: true }
    );
  }

  /**
   * Submit reflection/attempt for an individual problem within an active assessment.
   * Authenticated: requires valid Bearer token.
   */
  public async submitAssessmentProblem(
    id: string,
    submission: AssessmentProblemSubmission,
    options?: RequestOptions
  ): Promise<AssessmentResponse> {
    return this.request<AssessmentResponse>(
      `/assessments/${encodeURIComponent(id)}/submit-problem`,
      'POST',
      submission,
      { ...options, requiresAuth: true }
    );
  }

  /**
   * Complete an active assessment session and compute objective performance summary.
   * Authenticated: requires valid Bearer token.
   */
  public async completeAssessment(
    id: string,
    options?: RequestOptions
  ): Promise<AssessmentResponse> {
    return this.request<AssessmentResponse>(
      `/assessments/${encodeURIComponent(id)}/complete`,
      'POST',
      {},
      { ...options, requiresAuth: true }
    );
  }

  /**
   * Abandon an active assessment session prematurely.
   * Authenticated: requires valid Bearer token.
   */
  public async abandonAssessment(
    id: string,
    options?: RequestOptions
  ): Promise<AssessmentResponse> {
    return this.request<AssessmentResponse>(
      `/assessments/${encodeURIComponent(id)}/abandon`,
      'POST',
      {},
      { ...options, requiresAuth: true }
    );
  }

  /**
   * List paginated historical assessment sessions for authenticated student.
   * Authenticated: requires valid Bearer token.
   */
  public async listAssessments(
    params?: AssessmentQueryParams,
    options?: RequestOptions
  ): Promise<AssessmentListResponse> {
    return this.request<AssessmentListResponse>(
      '/assessments',
      'GET',
      undefined,
      { ...options, requiresAuth: true },
      params as Record<string, unknown>
    );
  }
}

/**
 * Default singleton instance utilizing application environment configuration.
 */
export const apiClient = new ApiClient();

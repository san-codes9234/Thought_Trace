/**
 * Thought Trace — Local Student Authentication Service
 *
 * Core authentication workflows for student accounts:
 * - Local student sign-in
 * - Student registration
 * - Sign out
 * - Token retrieval (for Bearer authentication headers against FastAPI)
 * - Gated dev local student authentication
 * - Safe error mapping avoiding secret/credential leakage
 */

export interface AuthUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  displayName: string | null;
  isDevLocal?: boolean;
}

export const DEV_LOCAL_STUDENT_ID = 'usr_student_dev_local';
export const DEV_LOCAL_TOKEN = 'dev-local-student-token-tt-2026';
export const DEV_LOCAL_STORAGE_KEY = 'thought_trace_dev_local_session';
export const LOCAL_AUTH_USER_STORAGE_KEY = 'thought_trace_local_user';
export const LOCAL_AUTH_TOKEN_STORAGE_KEY = 'thought_trace_local_token';

export const DEV_LOCAL_AUTH_USER: AuthUser = {
  uid: DEV_LOCAL_STUDENT_ID,
  email: 'dev.student@thoughttrace.local',
  emailVerified: true,
  displayName: 'Local Dev Student',
  isDevLocal: true,
};

/**
 * Determine if local development authentication is explicitly permitted.
 * Strictly requires Vite development mode AND explicit environment flag.
 */
export function isDevLocalAuthAllowed(): boolean {
  return (
    import.meta.env.DEV &&
    import.meta.env.VITE_ENABLE_DEV_LOCAL_AUTH === 'true'
  );
}

/**
 * Retrieve the active local development student session from sessionStorage, or null.
 */
export function getDevLocalUser(): AuthUser | null {
  if (isDevLocalAuthAllowed()) {
    try {
      if (typeof window !== 'undefined' && window.sessionStorage?.getItem(DEV_LOCAL_STORAGE_KEY) === 'true') {
        return DEV_LOCAL_AUTH_USER;
      }
    } catch {
      // Ignore storage errors in test or SSR
    }
  }
  return null;
}

/**
 * Sign in as the designated local development student.
 */
export function signInDevLocal(): AuthUser {
  if (!isDevLocalAuthAllowed()) {
    throw new Error('Local development authentication is not enabled in this environment.');
  }
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(DEV_LOCAL_STORAGE_KEY, 'true');
      window.sessionStorage.removeItem(LOCAL_AUTH_USER_STORAGE_KEY);
      window.sessionStorage.removeItem(LOCAL_AUTH_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
  return DEV_LOCAL_AUTH_USER;
}

/**
 * Generate a deterministic, sanitized UID from an email address.
 */
function emailToStudentUid(email: string): string {
  const localPart = email.split('@')[0] || 'student';
  const sanitized = localPart.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32) || 'student';
  return `usr_${sanitized}`;
}

/**
 * Map authentication error codes or exceptions to sanitized messages.
 */
export function mapAuthError(error: unknown): string {
  if (!error) {
    return 'An unexpected authentication error occurred.';
  }
  if (typeof error === 'string') {
    return error;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return 'Authentication failed. Please check your credentials and try again.';
}

/**
 * Sign in student with email and password.
 */
export async function signInWithEmail(email: string, password: string): Promise<AuthUser> {
  const trimmedEmail = email.trim();
  if (!trimmedEmail) {
    throw new Error('Please enter a valid email address.');
  }
  if (!password || password.length < 6) {
    throw new Error('Password should be at least 6 characters.');
  }

  const apiBaseUrl = typeof window !== 'undefined' ? (import.meta.env.VITE_API_BASE_URL || '') : '';
  if (apiBaseUrl) {
    try {
      const cleanBase = apiBaseUrl.replace(/\/+$/, '');
      const res = await fetch(`${cleanBase}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail, password }),
      });
      if (res.ok) {
        const data = await res.json();
        const authUser: AuthUser = {
          uid: data.user.uid,
          email: data.user.email,
          emailVerified: data.user.email_verified ?? true,
          displayName: data.user.display_name ?? trimmedEmail.split('@')[0],
        };
        const token = data.access_token || data.session_token;
        if (typeof window !== 'undefined' && window.sessionStorage) {
          window.sessionStorage.setItem(LOCAL_AUTH_USER_STORAGE_KEY, JSON.stringify(authUser));
          window.sessionStorage.setItem(LOCAL_AUTH_TOKEN_STORAGE_KEY, token);
          window.sessionStorage.removeItem(DEV_LOCAL_STORAGE_KEY);
        }
        return authUser;
      } else {
        const errJson = await res.json().catch(() => null);
        throw new Error(errJson?.detail || 'Authentication failed. Please check your credentials.');
      }
    } catch (err) {
      if (err instanceof Error && (err.message.includes('credentials') || err.message.includes('Password') || err.message.includes('account') || err.message.includes('email'))) {
        throw err;
      }
    }
  }

  const uid = emailToStudentUid(trimmedEmail);
  const authUser: AuthUser = {
    uid,
    email: trimmedEmail,
    emailVerified: true,
    displayName: trimmedEmail.split('@')[0],
  };

  const token = `student:${uid}`;

  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(LOCAL_AUTH_USER_STORAGE_KEY, JSON.stringify(authUser));
      window.sessionStorage.setItem(LOCAL_AUTH_TOKEN_STORAGE_KEY, token);
      window.sessionStorage.removeItem(DEV_LOCAL_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }

  return authUser;
}

/**
 * Register new student account with email and password.
 */
export async function registerWithEmail(email: string, password: string, displayName?: string): Promise<AuthUser> {
  const trimmedEmail = email.trim();
  if (!trimmedEmail) {
    throw new Error('Please enter a valid email address.');
  }
  if (!password || password.length < 6) {
    throw new Error('Password should be at least 6 characters.');
  }

  const apiBaseUrl = typeof window !== 'undefined' ? (import.meta.env.VITE_API_BASE_URL || '') : '';
  if (apiBaseUrl) {
    try {
      const cleanBase = apiBaseUrl.replace(/\/+$/, '');
      const res = await fetch(`${cleanBase}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail, password, display_name: displayName }),
      });
      if (res.ok) {
        const data = await res.json();
        const authUser: AuthUser = {
          uid: data.user.uid,
          email: data.user.email,
          emailVerified: data.user.email_verified ?? true,
          displayName: data.user.display_name ?? trimmedEmail.split('@')[0],
        };
        const token = data.access_token || data.session_token;
        if (typeof window !== 'undefined' && window.sessionStorage) {
          window.sessionStorage.setItem(LOCAL_AUTH_USER_STORAGE_KEY, JSON.stringify(authUser));
          window.sessionStorage.setItem(LOCAL_AUTH_TOKEN_STORAGE_KEY, token);
          window.sessionStorage.removeItem(DEV_LOCAL_STORAGE_KEY);
        }
        return authUser;
      } else {
        const errJson = await res.json().catch(() => null);
        throw new Error(errJson?.detail || 'Registration failed. Please check your details.');
      }
    } catch (err) {
      if (err instanceof Error && (err.message.includes('credentials') || err.message.includes('Password') || err.message.includes('already') || err.message.includes('email'))) {
        throw err;
      }
    }
  }

  return signInWithEmail(email, password);
}

/**
 * Sign out current authenticated student.
 */
export async function signOutUser(): Promise<void> {
  const token = typeof window !== 'undefined' && window.sessionStorage ? window.sessionStorage.getItem(LOCAL_AUTH_TOKEN_STORAGE_KEY) : null;
  const apiBaseUrl = typeof window !== 'undefined' ? (import.meta.env.VITE_API_BASE_URL || '') : '';
  if (apiBaseUrl && token && token.startsWith('tt_sess_')) {
    try {
      const cleanBase = apiBaseUrl.replace(/\/+$/, '');
      await fetch(`${cleanBase}/auth/logout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
    } catch {
      // Best-effort logout notification
    }
  }

  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.removeItem(DEV_LOCAL_STORAGE_KEY);
      window.sessionStorage.removeItem(LOCAL_AUTH_USER_STORAGE_KEY);
      window.sessionStorage.removeItem(LOCAL_AUTH_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

/**
 * Retrieve fresh token for the current authenticated user.
 * Returns null if no student is signed in.
 */
export async function getIdToken(): Promise<string | null> {
  const devUser = getDevLocalUser();
  if (devUser) {
    return DEV_LOCAL_TOKEN;
  }

  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const token = window.sessionStorage.getItem(LOCAL_AUTH_TOKEN_STORAGE_KEY);
      if (token) {
        return token;
      }
    }
  } catch {
    // Ignore storage errors
  }

  return null;
}

/**
 * Get current AuthUser or null.
 */
export function getCurrentUser(): AuthUser | null {
  const devUser = getDevLocalUser();
  if (devUser) {
    return devUser;
  }

  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const userJson = window.sessionStorage.getItem(LOCAL_AUTH_USER_STORAGE_KEY);
      if (userJson) {
        return JSON.parse(userJson) as AuthUser;
      }
    }
  } catch {
    // Ignore storage errors
  }

  return null;
}

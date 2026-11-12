/**
 * Thought Trace — Local Student Authentication Foundation Tests
 *
 * Exercises:
 * 1. Local student authentication service (sign-in, registration, sign-out, token retrieval).
 * 2. Session storage persistence and deterministic student UID derivation.
 * 3. Sanitized error mapping preventing credential and token leakage.
 * 4. AuthContext, AuthProvider, and useAuth lifecycle.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, screen, act, waitFor } from '@testing-library/react';
import React from 'react';
import {
  signInWithEmail,
  registerWithEmail,
  signOutUser,
  getIdToken,
  getCurrentUser,
  mapAuthError,
  DEV_LOCAL_TOKEN,
  DEV_LOCAL_STORAGE_KEY,
} from '../services/auth';
import { AuthProvider } from '../contexts/AuthContext';
import { useAuth } from '../hooks/useAuth';

function AuthStateProbe() {
  const { user, isConfigured, loading, signIn, signOut, error } = useAuth();
  return (
    <div>
      <div data-testid="auth-loading">{loading ? 'loading' : 'ready'}</div>
      <div data-testid="auth-configured">{isConfigured ? 'configured' : 'unconfigured'}</div>
      <div data-testid="auth-user">{user ? user.email : 'anonymous'}</div>
      <div data-testid="auth-uid">{user ? user.uid : 'none'}</div>
      <div data-testid="auth-error">{error || 'no-error'}</div>
      <button onClick={() => signIn('student@example.com', 'password123')}>Sign In</button>
      <button onClick={() => signOut()}>Sign Out</button>
    </div>
  );
}

describe('Local Student Authentication Service', () => {
  const originalApiBase = import.meta.env.VITE_API_BASE_URL;

  beforeEach(() => {
    sessionStorage.clear();
    (import.meta.env as Record<string, unknown>).VITE_API_BASE_URL = '';
  });

  afterEach(() => {
    sessionStorage.clear();
    (import.meta.env as Record<string, unknown>).VITE_API_BASE_URL = originalApiBase;
  });

  it('rejects empty or whitespace email address', async () => {
    await expect(signInWithEmail('   ', 'password123')).rejects.toThrow(
      'Please enter a valid email address.'
    );
  });

  it('rejects password shorter than 6 characters', async () => {
    await expect(signInWithEmail('student@example.com', '12345')).rejects.toThrow(
      'Password should be at least 6 characters.'
    );
  });

  it('successfully signs in student with valid email and password', async () => {
    const user = await signInWithEmail('alice@example.com', 'password123');
    expect(user.email).toBe('alice@example.com');
    expect(user.uid).toBe('usr_alice');
    expect(user.emailVerified).toBe(true);

    const currentUser = getCurrentUser();
    expect(currentUser).not.toBeNull();
    expect(currentUser?.email).toBe('alice@example.com');

    const token = await getIdToken();
    expect(token).toBe('student:usr_alice');
  });

  it('successfully registers new student account', async () => {
    const user = await registerWithEmail('bob@university.edu', 'secret123');
    expect(user.email).toBe('bob@university.edu');
    expect(user.uid).toBe('usr_bob');

    const token = await getIdToken();
    expect(token).toBe('student:usr_bob');
  });

  it('clears session on signOutUser', async () => {
    await signInWithEmail('student@example.com', 'password123');
    expect(getCurrentUser()).not.toBeNull();
    expect(await getIdToken()).not.toBeNull();

    await signOutUser();
    expect(getCurrentUser()).toBeNull();
    expect(await getIdToken()).toBeNull();
  });

  it('returns DEV_LOCAL_TOKEN when dev local session is active', async () => {
    (import.meta.env as Record<string, unknown>).VITE_ENABLE_DEV_LOCAL_AUTH = 'true';
    sessionStorage.setItem(DEV_LOCAL_STORAGE_KEY, 'true');
    const token = await getIdToken();
    expect(token).toBe(DEV_LOCAL_TOKEN);
  });

  it('sanitizes error messages appropriately', () => {
    expect(mapAuthError('Custom error string')).toBe('Custom error string');
    expect(mapAuthError(new Error('Connection failed'))).toBe('Connection failed');
    expect(mapAuthError(null)).toBe('An unexpected authentication error occurred.');
  });
});

describe('AuthProvider & useAuth Lifecycle', () => {
  const originalApiBase = import.meta.env.VITE_API_BASE_URL;

  beforeEach(() => {
    sessionStorage.clear();
    (import.meta.env as Record<string, unknown>).VITE_API_BASE_URL = '';
  });

  afterEach(() => {
    sessionStorage.clear();
    (import.meta.env as Record<string, unknown>).VITE_API_BASE_URL = originalApiBase;
  });

  it('initializes with anonymous user and configured status', async () => {
    render(
      <AuthProvider>
        <AuthStateProbe />
      </AuthProvider>
    );

    expect(screen.getByTestId('auth-loading')).toHaveTextContent('ready');
    expect(screen.getByTestId('auth-configured')).toHaveTextContent('configured');
    expect(screen.getByTestId('auth-user')).toHaveTextContent('anonymous');
  });

  it('allows sign-in and updates state reactively', async () => {
    render(
      <AuthProvider>
        <AuthStateProbe />
      </AuthProvider>
    );

    await act(async () => {
      screen.getByText('Sign In').click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('auth-user')).toHaveTextContent('student@example.com');
      expect(screen.getByTestId('auth-uid')).toHaveTextContent('usr_student');
    });

    await act(async () => {
      screen.getByText('Sign Out').click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('auth-user')).toHaveTextContent('anonymous');
    });
  });
});

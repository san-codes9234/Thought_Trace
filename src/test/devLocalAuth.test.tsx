import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

import {
  DEV_LOCAL_STUDENT_ID,
  DEV_LOCAL_TOKEN,
  DEV_LOCAL_STORAGE_KEY,
  isDevLocalAuthAllowed,
  signInDevLocal,
  getDevLocalUser,
  signOutUser,
  getIdToken,
} from '../services/auth';
import { AuthProvider } from '../contexts/AuthContext';
import { LoginPage } from '../pages/LoginPage';
import { ProtectedRoute } from '../components/ProtectedRoute';

describe('Local Development Authentication Gating & Workflow', () => {
  const originalEnv = { ...import.meta.env };

  beforeEach(() => {
    sessionStorage.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    sessionStorage.clear();
    Object.assign(import.meta.env, originalEnv);
  });

  describe('isDevLocalAuthAllowed gating', () => {
    it('returns false when VITE_ENABLE_DEV_LOCAL_AUTH is not set or false', () => {
      (import.meta.env as Record<string, unknown>).DEV = true;
      (import.meta.env as Record<string, unknown>).VITE_ENABLE_DEV_LOCAL_AUTH = 'false';
      expect(isDevLocalAuthAllowed()).toBe(false);

      delete (import.meta.env as Record<string, unknown>).VITE_ENABLE_DEV_LOCAL_AUTH;
      expect(isDevLocalAuthAllowed()).toBe(false);
    });

    it('returns false when in production mode even if flag is true', () => {
      (import.meta.env as Record<string, unknown>).DEV = false;
      (import.meta.env as Record<string, unknown>).PROD = true;
      (import.meta.env as Record<string, unknown>).VITE_ENABLE_DEV_LOCAL_AUTH = 'true';
      expect(isDevLocalAuthAllowed()).toBe(false);
    });

    it('returns true when in DEV mode and flag is explicitly true', () => {
      (import.meta.env as Record<string, unknown>).DEV = true;
      (import.meta.env as Record<string, unknown>).VITE_ENABLE_DEV_LOCAL_AUTH = 'true';
      expect(isDevLocalAuthAllowed()).toBe(true);
    });
  });

  describe('signInDevLocal and getIdToken', () => {
    it('throws error when trying to sign in while dev local auth is disallowed', () => {
      (import.meta.env as Record<string, unknown>).DEV = true;
      (import.meta.env as Record<string, unknown>).VITE_ENABLE_DEV_LOCAL_AUTH = 'false';

      expect(() => signInDevLocal()).toThrow('Local development authentication is not enabled');
    });

    it('signs in and persists session in sessionStorage when allowed', async () => {
      (import.meta.env as Record<string, unknown>).DEV = true;
      (import.meta.env as Record<string, unknown>).VITE_ENABLE_DEV_LOCAL_AUTH = 'true';

      const user = signInDevLocal();
      expect(user.uid).toBe(DEV_LOCAL_STUDENT_ID);
      expect(user.isDevLocal).toBe(true);
      expect(sessionStorage.getItem(DEV_LOCAL_STORAGE_KEY)).toBe('true');

      const retrieved = getDevLocalUser();
      expect(retrieved).not.toBeNull();
      expect(retrieved?.uid).toBe(DEV_LOCAL_STUDENT_ID);

      const token = await getIdToken();
      expect(token).toBe(DEV_LOCAL_TOKEN);
    });

    it('signOutUser clears the session and resets token', async () => {
      (import.meta.env as Record<string, unknown>).DEV = true;
      (import.meta.env as Record<string, unknown>).VITE_ENABLE_DEV_LOCAL_AUTH = 'true';

      signInDevLocal();
      expect(getDevLocalUser()).not.toBeNull();

      await signOutUser();
      expect(getDevLocalUser()).toBeNull();
      expect(sessionStorage.getItem(DEV_LOCAL_STORAGE_KEY)).toBeNull();

      const token = await getIdToken();
      expect(token).toBeNull();
    });
  });

  describe('UI Integration in LoginPage and ProtectedRoute', () => {
    it('does NOT render Local Development Student button when flag is disabled', () => {
      (import.meta.env as Record<string, unknown>).DEV = true;
      (import.meta.env as Record<string, unknown>).VITE_ENABLE_DEV_LOCAL_AUTH = 'false';

      render(
        <AuthProvider>
          <MemoryRouter initialEntries={['/login']}>
            <LoginPage />
          </MemoryRouter>
        </AuthProvider>
      );

      expect(screen.queryByTestId('dev-local-login-section')).not.toBeInTheDocument();
      expect(screen.queryByText(/Sign In as Local Development Student/i)).not.toBeInTheDocument();
    });

    it('renders Local Development Student button when flag is enabled and logs in', async () => {
      (import.meta.env as Record<string, unknown>).DEV = true;
      (import.meta.env as Record<string, unknown>).VITE_ENABLE_DEV_LOCAL_AUTH = 'true';

      render(
        <AuthProvider>
          <MemoryRouter initialEntries={['/login']}>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route
                path="/app"
                element={
                  <ProtectedRoute>
                    <div data-testid="protected-app-content">Welcome Local Student</div>
                  </ProtectedRoute>
                }
              />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      );

      const devButton = screen.getByRole('button', {
        name: /Sign In as Local Development Student/i,
      });
      expect(devButton).toBeInTheDocument();

      fireEvent.click(devButton);

      await waitFor(() => {
        expect(screen.getByTestId('protected-app-content')).toBeInTheDocument();
      });
      expect(screen.getByText('Welcome Local Student')).toBeInTheDocument();
    });
  });
});

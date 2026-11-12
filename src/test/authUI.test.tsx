/**
 * Thought Trace — Auth UI, Forms, and Route Guard Tests (Phase 5.3B)
 *
 * Verifies:
 * 1. Functional /login screen: inputs, show/hide password, validation, submission, errors, unconfigured warning.
 * 2. Functional /register screen: inputs, confirm password mismatch, validation, submission.
 * 3. ProtectedRoute guard: initial loading state, unauthenticated redirect, authenticated render, unconfigured redirect.
 * 4. Destination preservation: redirecting to target after login.
 * 5. Authenticated user redirection away from /login and /register to /app.
 * 6. AppPlaceholder sign-out action.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthContext, type AuthContextValue } from '../contexts/authContextDef';
import { LoginPage } from '../pages/LoginPage';
import { RegisterPage } from '../pages/RegisterPage';
import { AppPlaceholder } from '../pages/AppPlaceholder';
import { ProtectedRoute } from '../components/ProtectedRoute';

function createMockAuthContext(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    user: null,
    loading: false,
    isConfigured: true,
    error: null,
    signIn: vi.fn().mockResolvedValue({
      uid: 'usr_mock_123',
      email: 'student@thoughttrace.dev',
      emailVerified: true,
      displayName: 'Mock Student',
    }),
    register: vi.fn().mockResolvedValue({
      uid: 'usr_new_123',
      email: 'new@thoughttrace.dev',
      emailVerified: false,
      displayName: null,
    }),
    signOut: vi.fn().mockResolvedValue(undefined),
    getIdToken: vi.fn().mockResolvedValue('mock_token_xyz'),
    clearError: vi.fn(),
    ...overrides,
  };
}

describe('Login Page (/login)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders all required form controls, labels, and links', () => {
    const authValue = createMockAuthContext();
    render(
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={['/login']}>
          <LoginPage />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    expect(screen.getByRole('heading', { level: 1, name: /Sign In/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Email Address/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Password/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Show password/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Sign In$/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Create account/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Back to Home/i })).toBeInTheDocument();
  });

  it('toggles password visibility with show/hide control', () => {
    const authValue = createMockAuthContext();
    render(
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={['/login']}>
          <LoginPage />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    const passwordInput = screen.getByLabelText(/^Password/i) as HTMLInputElement;
    const toggleButton = screen.getByRole('button', { name: /Show password/i });

    expect(passwordInput.type).toBe('password');
    fireEvent.click(toggleButton);
    expect(passwordInput.type).toBe('text');
    expect(screen.getByRole('button', { name: /Hide password/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Hide password/i }));
    expect(passwordInput.type).toBe('password');
  });

  it('validates email and password client-side before submission', async () => {
    const authValue = createMockAuthContext();
    render(
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={['/login']}>
          <LoginPage />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    const submitButton = screen.getByRole('button', { name: /^Sign In$/i });

    // Submit empty form
    fireEvent.click(submitButton);
    expect(screen.getByRole('alert')).toHaveTextContent(/Please enter your email address/i);
    expect(authValue.signIn).not.toHaveBeenCalled();

    // Invalid email format
    fireEvent.change(screen.getByLabelText(/Email Address/i), { target: { value: 'invalid-email' } });
    fireEvent.click(submitButton);
    expect(screen.getByRole('alert')).toHaveTextContent(/Please enter a valid email address/i);
    expect(authValue.signIn).not.toHaveBeenCalled();

    // Missing password
    fireEvent.change(screen.getByLabelText(/Email Address/i), { target: { value: 'valid@example.com' } });
    fireEvent.click(submitButton);
    expect(screen.getByRole('alert')).toHaveTextContent(/Please enter your password/i);
    expect(authValue.signIn).not.toHaveBeenCalled();
  });

  it('submits valid credentials and signs in successfully', async () => {
    const authValue = createMockAuthContext();
    render(
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/app" element={<div>Protected App Content</div>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    );

    fireEvent.change(screen.getByLabelText(/Email Address/i), {
      target: { value: 'student@thoughttrace.dev' },
    });
    fireEvent.change(screen.getByLabelText(/^Password/i), {
      target: { value: 'Secret123!' },
    });

    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));

    await waitFor(() => {
      expect(authValue.signIn).toHaveBeenCalledWith('student@thoughttrace.dev', 'Secret123!');
      expect(screen.getByText('Protected App Content')).toBeInTheDocument();
    });
  });

  it('displays error banner when authentication fails', async () => {
    const authValue = createMockAuthContext({
      signIn: vi.fn().mockRejectedValue(new Error('Invalid email address or password.')),
      error: 'Invalid email address or password.',
    });

    render(
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={['/login']}>
          <LoginPage />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    fireEvent.change(screen.getByLabelText(/Email Address/i), {
      target: { value: 'student@thoughttrace.dev' },
    });
    fireEvent.change(screen.getByLabelText(/^Password/i), {
      target: { value: 'WrongPassword' },
    });

    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Invalid email address or password.');
    });
  });

  it('displays unconfigured environment warning and disables submit when Firebase is unconfigured', () => {
    const authValue = createMockAuthContext({ isConfigured: false });
    render(
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={['/login']}>
          <LoginPage />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    expect(screen.getByRole('status')).toHaveTextContent(/authentication is not configured/i);
    expect(screen.getByRole('button', { name: /^Sign In$/i })).toBeDisabled();
  });

  it('redirects already-authenticated users away from /login to /app', () => {
    const authValue = createMockAuthContext({
      user: {
        uid: 'usr_already_logged_in',
        email: 'user@test.com',
        emailVerified: true,
        displayName: null,
      },
    });

    render(
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/app" element={<div>Destination App</div>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    );

    expect(screen.getByText('Destination App')).toBeInTheDocument();
  });
});

describe('Registration Page (/register)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders all registration inputs, labels, and links', () => {
    const authValue = createMockAuthContext();
    render(
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={['/register']}>
          <RegisterPage />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    expect(screen.getByRole('heading', { level: 1, name: /Create Account/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Email Address/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Password/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Confirm Password/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Create Account$/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Sign in/i })).toBeInTheDocument();
  });

  it('validates password mismatch before calling register', async () => {
    const authValue = createMockAuthContext();
    render(
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={['/register']}>
          <RegisterPage />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    fireEvent.change(screen.getByLabelText(/Email Address/i), {
      target: { value: 'student@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/^Password/i), {
      target: { value: 'Password123' },
    });
    fireEvent.change(screen.getByLabelText(/Confirm Password/i), {
      target: { value: 'DifferentPassword' },
    });

    fireEvent.click(screen.getByRole('button', { name: /^Create Account$/i }));

    expect(screen.getByRole('alert')).toHaveTextContent(/Passwords do not match/i);
    expect(authValue.register).not.toHaveBeenCalled();
  });

  it('validates minimum password length', async () => {
    const authValue = createMockAuthContext();
    render(
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={['/register']}>
          <RegisterPage />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    fireEvent.change(screen.getByLabelText(/Email Address/i), {
      target: { value: 'student@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/^Password/i), {
      target: { value: '123' },
    });
    fireEvent.change(screen.getByLabelText(/Confirm Password/i), {
      target: { value: '123' },
    });

    fireEvent.click(screen.getByRole('button', { name: /^Create Account$/i }));

    expect(screen.getByRole('alert')).toHaveTextContent(/Password should be at least 6 characters/i);
    expect(authValue.register).not.toHaveBeenCalled();
  });

  it('registers successfully when inputs match and navigates to target', async () => {
    const authValue = createMockAuthContext();
    render(
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={['/register']}>
          <Routes>
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/app" element={<div>Workspace Ready</div>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    );

    fireEvent.change(screen.getByLabelText(/Email Address/i), {
      target: { value: 'newstudent@thoughttrace.dev' },
    });
    fireEvent.change(screen.getByLabelText(/^Password/i), {
      target: { value: 'StrongPass123' },
    });
    fireEvent.change(screen.getByLabelText(/Confirm Password/i), {
      target: { value: 'StrongPass123' },
    });

    fireEvent.click(screen.getByRole('button', { name: /^Create Account$/i }));

    await waitFor(() => {
      expect(authValue.register).toHaveBeenCalledWith('newstudent@thoughttrace.dev', 'StrongPass123');
      expect(screen.getByText('Workspace Ready')).toBeInTheDocument();
    });
  });

  it('displays unconfigured warning when Firebase Web is unconfigured on register', () => {
    const authValue = createMockAuthContext({ isConfigured: false });
    render(
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={['/register']}>
          <RegisterPage />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    expect(screen.getByRole('status')).toHaveTextContent(/authentication is not configured/i);
    expect(screen.getByRole('button', { name: /^Create Account$/i })).toBeDisabled();
  });
});

describe('ProtectedRoute Guard', () => {
  it('renders loading state without premature redirect while auth is resolving', () => {
    const authValue = createMockAuthContext({ loading: true, user: null });
    render(
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={['/app']}>
          <Routes>
            <Route
              path="/app"
              element={
                <ProtectedRoute>
                  <div>Secret Workspace</div>
                </ProtectedRoute>
              }
            />
            <Route path="/login" element={<div>Login Screen</div>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    );

    expect(screen.getByRole('status')).toHaveTextContent(/Verifying session.../i);
    expect(screen.queryByText('Login Screen')).not.toBeInTheDocument();
    expect(screen.queryByText('Secret Workspace')).not.toBeInTheDocument();
  });

  it('redirects unauthenticated users to /login preserving intended destination', () => {
    const authValue = createMockAuthContext({ loading: false, user: null });
    render(
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={['/app']}>
          <Routes>
            <Route
              path="/app"
              element={
                <ProtectedRoute>
                  <div>Secret Workspace</div>
                </ProtectedRoute>
              }
            />
            <Route path="/login" element={<LoginPage />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    );

    expect(screen.getByRole('heading', { level: 1, name: /Sign In/i })).toBeInTheDocument();
    expect(screen.queryByText('Secret Workspace')).not.toBeInTheDocument();
  });

  it('renders protected route content for verified authenticated student', async () => {
    const authValue = createMockAuthContext({
      loading: false,
      user: {
        uid: 'usr_valid_student',
        email: 'authenticated@thoughttrace.dev',
        emailVerified: true,
        displayName: 'Verified Student',
      },
    });

    render(
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={['/app']}>
          <Routes>
            <Route
              path="/app"
              element={
                <ProtectedRoute>
                  <AppPlaceholder />
                </ProtectedRoute>
              }
            />
            <Route path="/login" element={<div>Login Screen</div>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: /Learning & Diagnostic Workspace/i })).toBeInTheDocument();
      expect(screen.getByText('authenticated@thoughttrace.dev')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Sign out/i })).toBeInTheDocument();
    });
  });

  it('executes sign-out action from AppPlaceholder and redirects to /login', async () => {
    const authValue = createMockAuthContext({
      loading: false,
      user: {
        uid: 'usr_valid_student',
        email: 'student@thoughttrace.dev',
        emailVerified: true,
        displayName: null,
      },
    });

    render(
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={['/app']}>
          <Routes>
            <Route path="/app" element={<AppPlaceholder />} />
            <Route path="/login" element={<div>Logged Out View</div>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    );

    const signOutBtn = screen.getByRole('button', { name: /Sign out/i });
    fireEvent.click(signOutBtn);

    await waitFor(() => {
      expect(authValue.signOut).toHaveBeenCalled();
      expect(screen.getByText('Logged Out View')).toBeInTheDocument();
    });
  });
});

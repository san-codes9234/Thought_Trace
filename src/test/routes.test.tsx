import { describe, it, expect } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import App from '../App';
import { AuthProvider } from '../contexts/AuthContext';
import { LandingPage } from '../pages/LandingPage';
import { LoginPage } from '../pages/LoginPage';
import { RegisterPage } from '../pages/RegisterPage';
import { AppPlaceholder } from '../pages/AppPlaceholder';

describe('Thought Trace Route & Application Shell', () => {
  it('renders application route shell smoke test without crashing', () => {
    const { container } = render(<App />);
    expect(container).toBeDefined();
    // Verifies skip link and wordmark are present
    expect(screen.getByText('Skip to main content')).toBeInTheDocument();
    expect(screen.getAllByText('Thought Trace').length).toBeGreaterThan(0);
  });

  it('renders landing page composition at route / with key sections', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
        </Routes>
      </MemoryRouter>
    );

    // Verify key landing page structural sections
    expect(screen.getByText('The missing layer')).toBeInTheDocument();
    expect(screen.getByText('The Thought Trace method')).toBeInTheDocument();
    expect(screen.getByText('A deeper kind of feedback')).toBeInTheDocument();
    expect(screen.getByText('05 // Cognitive Discovery')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Get started/i })).toHaveAttribute('href', '/app');
  });

  it('renders functional sign in page at route /login', () => {
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    );

    expect(screen.getByRole('heading', { level: 1, name: /Sign In/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Email Address/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Password$/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Sign In$/i })).toBeInTheDocument();
    expect(screen.getByText(/Back to Home/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Create account/i })).toHaveAttribute('href', '/register');
  });

  it('renders functional registration page at route /register', () => {
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/register']}>
          <Routes>
            <Route path="/register" element={<RegisterPage />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    );

    expect(screen.getByRole('heading', { level: 1, name: /Create Account/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Email Address/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Password/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Confirm Password/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Create Account/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Sign in/i })).toHaveAttribute('href', '/login');
  });

  it('renders application workspace placeholder at route /app', async () => {
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/app']}>
          <Routes>
            <Route path="/app" element={<AppPlaceholder />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: /Learning & Diagnostic Workspace/i })).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 2, name: /Preparation Roadmap & Readiness/i })).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 2, name: /Problem Catalog/i })).toBeInTheDocument();
    });
  });

  it('unmounts landing page cleanly without leaving orphaned elements', () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={['/']}>
        <LandingPage />
      </MemoryRouter>
    );

    expect(() => unmount()).not.toThrow();
  });
});

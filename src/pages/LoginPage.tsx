/**
 * Thought Trace — Student Sign In Screen
 *
 * Provides authenticated student access with:
 * - Email and password input controls with accessible labels
 * - Show/hide password visibility toggle
 * - Client-side validation and duplicate submission prevention
 * - Sanitized authentication error messages
 * - Graceful unconfigured Firebase environment warning
 * - Redirect preservation of intended destination
 */
import React, { useState } from 'react';
import { Link, useNavigate, useLocation, Navigate } from 'react-router-dom';
import { ArrowLeft, LogIn, Eye, EyeOff, AlertCircle } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { VenomButton } from '@/components/VenomButton';

export function LoginPage() {
  const {
    user,
    isConfigured,
    isDevLocalAllowed,
    signInDevLocal,
    loading,
    signIn,
    error: authError,
    clearError,
  } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  // Retrieve destination path if redirected from a protected route
  const fromLocation = (location.state as { from?: { pathname?: string } })?.from?.pathname || '/app';

  // If already authenticated and not loading, redirect to target or /app
  if (!loading && user) {
    return <Navigate to={fromLocation} replace />;
  }

  const handleDevLocalLogin = async () => {
    setLocalError(null);
    clearError();
    setIsSubmitting(true);
    try {
      if (signInDevLocal) {
        await signInDevLocal();
        navigate(fromLocation, { replace: true });
      } else {
        setLocalError('Local development authentication is not available.');
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Local development sign-in failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearError();

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setLocalError('Please enter your email address.');
      return;
    }

    if (!/\S+@\S+\.\S+/.test(trimmedEmail)) {
      setLocalError('Please enter a valid email address.');
      return;
    }

    if (!password) {
      setLocalError('Please enter your password.');
      return;
    }

    setIsSubmitting(true);
    try {
      await signIn(trimmedEmail, password);
      navigate(fromLocation, { replace: true });
    } catch {
      // Auth error is captured in auth context state
    } finally {
      setIsSubmitting(false);
    }
  };

  const displayedError = localError || authError;

  return (
    <div className="site-shell min-h-screen flex flex-col justify-between p-6 md:p-12">
      <header className="site-header static flex justify-between items-center w-full max-w-5xl mx-auto py-4">
        <Link to="/" className="wordmark" aria-label="Thought Trace home">
          <span className="wordmark-mark">T</span>
          <span>Thought Trace</span>
        </Link>
        <Link
          to="/"
          className="text-link inline-flex items-center gap-1.5 text-xs text-[#9b9e9b] hover:text-[#f0ece2]"
        >
          <ArrowLeft size={14} /> Back to Home
        </Link>
      </header>

      <main className="w-full max-w-md mx-auto my-auto p-8 rounded-xl border border-white/10 bg-[#121517] shadow-2xl">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-lg bg-[#c0a77e]/15 border border-[#c0a77e]/30 flex items-center justify-center text-[#c0a77e]">
            <LogIn size={20} />
          </div>
          <div>
            <h1 className="text-xl font-medium text-[#f0ece2]">Sign In</h1>
            <p className="text-xs text-[#9b9e9b]">Access your student preparation workspace</p>
          </div>
        </div>

        {!isConfigured && (
          <div
            className="mb-6 p-3 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-200 text-xs flex items-start gap-2.5 leading-relaxed"
            role="status"
          >
            <AlertCircle size={16} className="shrink-0 text-amber-400 mt-0.5" />
            <span>Authentication is not configured in this environment.</span>
          </div>
        )}

        {displayedError && (
          <div
            className="mb-6 p-3 rounded-lg border border-red-500/30 bg-red-500/10 text-red-200 text-xs flex items-start gap-2.5 leading-relaxed"
            role="alert"
            aria-live="assertive"
          >
            <AlertCircle size={16} className="shrink-0 text-red-400 mt-0.5" />
            <span>{displayedError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label htmlFor="email" className="block text-xs font-medium text-[#f0ece2] mb-1.5">
              Email Address
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              required
              disabled={isSubmitting}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (localError) setLocalError(null);
              }}
              placeholder="student@example.com"
              className="w-full px-3.5 py-2.5 rounded-lg border border-white/10 bg-[#0a0c0d] text-sm text-[#f0ece2] placeholder-[#6d726e] shadow-amber-inset focus:border-[#c0a77e] focus:outline-none focus:ring-1 focus:ring-[#c66a27]/30 transition-all disabled:opacity-50"
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-xs font-medium text-[#f0ece2] mb-1.5">
              Password
            </label>
            <div className="relative">
              <input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                disabled={isSubmitting}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (localError) setLocalError(null);
                }}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 pr-10 rounded-lg border border-white/10 bg-[#0a0c0d] text-sm text-[#f0ece2] placeholder-[#6d726e] shadow-amber-inset focus:border-[#c0a77e] focus:outline-none focus:ring-1 focus:ring-[#c66a27]/30 transition-all disabled:opacity-50"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9b9e9b] hover:text-[#f0ece2] transition-colors"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                tabIndex={0}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <div className="pt-2 flex justify-center">
            <VenomButton
              type="submit"
              disabled={isSubmitting || !isConfigured}
              label={isSubmitting ? 'Signing In...' : 'Sign In'}
              size={48}
              stageHeight={72}
              stageWidth="100%"
            />
          </div>
        </form>

        {isDevLocalAllowed && (
          <div className="mt-6 pt-6 border-t border-white/10" data-testid="dev-local-login-section">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-[11px] font-mono uppercase tracking-wider text-[#c0a77e]">
                Local Development Mode
              </span>
              <span className="text-[10px] text-[#9b9e9b] bg-white/5 border border-white/10 px-2 py-0.5 rounded">
                In-Memory
              </span>
            </div>
            <div className="flex justify-center">
              <VenomButton
                type="button"
                id="btn-dev-local-login"
                onClick={handleDevLocalLogin}
                disabled={isSubmitting}
                label="Sign In as Local Development Student"
                size={44}
                stageHeight={68}
                stageWidth="100%"
              />
            </div>
            <p className="mt-2 text-[10px] text-[#9b9e9b] text-center leading-relaxed">
              Uses in-memory persistence. No cloud credentials required.
            </p>
          </div>
        )}

        <div className="text-center pt-6 text-xs text-[#9b9e9b]">
          Don't have an account?{' '}
          <Link
            to="/register"
            state={location.state}
            className="text-[#c0a77e] hover:underline"
          >
            Create account
          </Link>
        </div>
      </main>

      <footer className="w-full max-w-5xl mx-auto py-4 text-center text-xs text-[#6d726e]">
        Thought Trace &copy; 2025 &bull; Technical Assessment Preparation
      </footer>
    </div>
  );
}

export default LoginPage;

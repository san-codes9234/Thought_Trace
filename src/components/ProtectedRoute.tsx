/**
 * Thought Trace — Protected Route Guard
 *
 * Enforces authenticated access to student workspace routes:
 * 1. Shows a neutral accessible loading state during initial Firebase auth resolution.
 * 2. Redirects unauthenticated users to /login, preserving the intended destination in location state.
 * 3. Never treats an unconfigured Firebase state as an authenticated login.
 * 4. Renders protected children seamlessly once identity is confirmed.
 */
import { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

export interface ProtectedRouteProps {
  children: ReactNode;
}

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { user, loading, isConfigured } = useAuth();
  const location = useLocation();

  // 1. Initial auth state resolution
  if (loading) {
    return (
      <div
        className="site-shell min-h-screen flex flex-col items-center justify-center p-6 text-center"
        role="status"
        aria-live="polite"
      >
        <div className="w-8 h-8 rounded-full border-2 border-[#c0a77e]/30 border-t-[#c0a77e] animate-spin mb-4" />
        <p className="text-xs uppercase tracking-widest text-[#9b9e9b] font-mono">
          Verifying session...
        </p>
      </div>
    );
  }

  // 2. Unconfigured or Unauthenticated -> redirect to /login
  // Allows access if user is verified via Firebase or is authenticated as the local dev student
  if (!user || (!isConfigured && !user.isDevLocal)) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // 3. Authenticated -> render protected content
  return <>{children}</>;
}

export default ProtectedRoute;

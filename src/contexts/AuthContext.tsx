/**
 * Thought Trace — Authentication Provider
 *
 * Provides real-time reactive authentication state tracking across the application
 * with local persistence and gated developer authentication.
 */
import React, {
  useEffect,
  useState,
  useCallback,
  type ReactNode,
} from 'react';
import {
  signInWithEmail,
  registerWithEmail,
  signOutUser,
  getIdToken,
  mapAuthError,
  getCurrentUser,
  signInDevLocal,
  isDevLocalAuthAllowed,
  type AuthUser,
} from '../services/auth';
import { AuthContext, type AuthContextValue } from './authContextDef';

export interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<AuthUser | null>(() => getCurrentUser());
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const configured = true;
  const devLocalAllowed = isDevLocalAuthAllowed();

  useEffect(() => {
    // Sync current user on mount
    setUser(getCurrentUser());
    setLoading(false);
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const handleSignIn = useCallback(async (email: string, password: string): Promise<AuthUser> => {
    setError(null);
    try {
      const authUser = await signInWithEmail(email, password);
      setUser(authUser);
      return authUser;
    } catch (err) {
      const sanitized = mapAuthError(err);
      setError(sanitized);
      throw new Error(sanitized);
    }
  }, []);

  const handleRegister = useCallback(async (email: string, password: string): Promise<AuthUser> => {
    setError(null);
    try {
      const authUser = await registerWithEmail(email, password);
      setUser(authUser);
      return authUser;
    } catch (err) {
      const sanitized = mapAuthError(err);
      setError(sanitized);
      throw new Error(sanitized);
    }
  }, []);

  const handleSignOut = useCallback(async (): Promise<void> => {
    setError(null);
    try {
      await signOutUser();
      setUser(null);
    } catch (err) {
      const sanitized = mapAuthError(err);
      setError(sanitized);
      throw new Error(sanitized);
    }
  }, []);

  const handleSignInDevLocal = useCallback(async (): Promise<AuthUser> => {
    setError(null);
    try {
      const devUser = signInDevLocal();
      setUser(devUser);
      return devUser;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to sign in as local development student';
      setError(msg);
      throw new Error(msg);
    }
  }, []);

  const handleGetIdToken = useCallback(async (): Promise<string | null> => {
    return getIdToken();
  }, []);

  const value: AuthContextValue = {
    user,
    loading,
    isConfigured: configured,
    isDevLocalAllowed: devLocalAllowed,
    error,
    signIn: handleSignIn,
    signInDevLocal: handleSignInDevLocal,
    register: handleRegister,
    signOut: handleSignOut,
    getIdToken: handleGetIdToken,
    clearError,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

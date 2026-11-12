import { createContext } from 'react';
import type { AuthUser } from '../services/auth';

export interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  isConfigured: boolean;
  isDevLocalAllowed?: boolean;
  error: string | null;
  signIn: (email: string, password: string) => Promise<AuthUser>;
  signInDevLocal?: () => Promise<AuthUser>;
  register: (email: string, password: string) => Promise<AuthUser>;
  signOut: () => Promise<void>;
  getIdToken: (forceRefresh?: boolean) => Promise<string | null>;
  clearError: () => void;
}

export const defaultAuthContextValue: AuthContextValue = {
  user: null,
  loading: false,
  isConfigured: false,
  isDevLocalAllowed: false,
  error: null,
  signIn: async () => {
    throw new Error('Authentication is not configured.');
  },
  signInDevLocal: async () => {
    throw new Error('Local development authentication is not configured.');
  },
  register: async () => {
    throw new Error('Authentication is not configured.');
  },
  signOut: async () => {},
  getIdToken: async () => null,
  clearError: () => {},
};

export const AuthContext = createContext<AuthContextValue>(defaultAuthContextValue);

import { useContext } from 'react';
import { AuthContext, type AuthContextValue } from '../contexts/authContextDef';

/**
 * Hook to consume Thought Trace authentication context.
 */
export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}

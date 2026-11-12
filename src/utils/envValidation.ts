/**
 * Thought Trace — Frontend Environment & API Configuration Validation Guard
 *
 * Enforces production build and runtime security requirements:
 * 1. Rejects missing or empty VITE_API_BASE_URL in production builds.
 * 2. Rejects placeholder values in all environments.
 * 3. Enforces HTTPS protocol in production builds.
 * 4. Strictly prohibits localhost, loopback, and unencrypted HTTP endpoints in production.
 * 5. Preserves localhost development workflows and testing environments.
 */

export interface EnvValidationResult {
  isValid: boolean;
  error?: string;
}

/**
 * Validates the API base URL against the active build/runtime mode.
 *
 * @param url The raw API base URL from environment or configuration
 * @param mode The active mode ('production', 'development', 'test', etc.)
 * @returns EnvValidationResult indicating whether the configuration is acceptable
 */
export function validateApiBaseUrl(
  url: string | undefined | null,
  mode: string = 'production'
): EnvValidationResult {
  const isProduction = mode === 'production';

  // 1. Missing or empty URL check
  if (!url || typeof url !== 'string' || url.trim() === '') {
    if (isProduction) {
      return {
        isValid: false,
        error:
          'VITE_API_BASE_URL is required for production builds. Please specify a valid HTTPS URL (e.g., https://api.yourdomain.com/api/v1).',
      };
    }
    return {
      isValid: false,
      error: 'API base URL is not configured. Please define VITE_API_BASE_URL in your environment.',
    };
  }

  const trimmed = url.trim();

  // 2. Reject placeholders
  if (trimmed.toLowerCase().includes('placeholder')) {
    return {
      isValid: false,
      error: 'API base URL contains a placeholder. Please configure a valid backend endpoint.',
    };
  }

  // 3. URL syntax parsing
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      isValid: false,
      error: `VITE_API_BASE_URL is malformed: "${trimmed}" is not a valid absolute URL.`,
    };
  }

  const hostname = parsed.hostname.toLowerCase();
  const isLocalhost =
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '0.0.0.0' ||
    hostname === '[::1]' ||
    hostname.endsWith('.localhost');

  // 4. Production Mode Restrictions
  if (isProduction) {
    if (parsed.protocol !== 'https:') {
      return {
        isValid: false,
        error: `Insecure protocol in production: VITE_API_BASE_URL must use 'https:', but got '${parsed.protocol}'.`,
      };
    }

    if (isLocalhost) {
      return {
        isValid: false,
        error: `Localhost endpoints are prohibited in production builds: VITE_API_BASE_URL points to '${hostname}'.`,
      };
    }
  } else {
    // 5. Development & Test Mode Requirements
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return {
        isValid: false,
        error: `Invalid protocol: VITE_API_BASE_URL must use 'http:' or 'https:', but got '${parsed.protocol}'.`,
      };
    }
  }

  return { isValid: true };
}

import { describe, it, expect, afterEach } from 'vitest';
import { validateApiBaseUrl } from '../utils/envValidation';
import { resolveApiBaseUrl, ApiError } from '../lib/apiClient';

describe('Frontend API Environment Validation Guard', () => {
  describe('validateApiBaseUrl', () => {
    it('rejects undefined, empty, or whitespace-only URL in production mode', () => {
      const res1 = validateApiBaseUrl(undefined, 'production');
      expect(res1.isValid).toBe(false);
      expect(res1.error).toContain('VITE_API_BASE_URL is required for production builds');

      const res2 = validateApiBaseUrl('', 'production');
      expect(res2.isValid).toBe(false);

      const res3 = validateApiBaseUrl('   ', 'production');
      expect(res3.isValid).toBe(false);
    });

    it('rejects placeholder URLs in all modes', () => {
      const resProd = validateApiBaseUrl('https://placeholder.api.com', 'production');
      expect(resProd.isValid).toBe(false);
      expect(resProd.error).toContain('contains a placeholder');

      const resDev = validateApiBaseUrl('http://placeholder:8000', 'development');
      expect(resDev.isValid).toBe(false);
      expect(resDev.error).toContain('contains a placeholder');
    });

    it('rejects malformed URLs in all modes', () => {
      const res = validateApiBaseUrl('not-a-valid-url', 'production');
      expect(res.isValid).toBe(false);
      expect(res.error).toContain('is not a valid absolute URL');
    });

    it('rejects insecure HTTP protocol in production mode', () => {
      const res = validateApiBaseUrl('http://api.thoughttrace.dev/api/v1', 'production');
      expect(res.isValid).toBe(false);
      expect(res.error).toContain("Insecure protocol in production: VITE_API_BASE_URL must use 'https:'");
    });

    it('rejects localhost and loopback addresses in production mode', () => {
      const localhostUrls = [
        'https://localhost:8000/api/v1',
        'https://127.0.0.1:8000/api/v1',
        'https://0.0.0.0:8000/api/v1',
        'https://[::1]:8000/api/v1',
        'https://sub.localhost:8000/api/v1',
      ];

      for (const url of localhostUrls) {
        const res = validateApiBaseUrl(url, 'production');
        expect(res.isValid).toBe(false);
        expect(res.error).toContain('Localhost endpoints are prohibited in production builds');
      }
    });

    it('accepts valid HTTPS external endpoint in production mode', () => {
      const validUrls = [
        'https://api.thoughttrace.dev/api/v1',
        'https://thoughttrace-backend-abc-xyz.a.run.app/api/v1',
        'https://api.university.edu:8443/api/v1',
      ];

      for (const url of validUrls) {
        const res = validateApiBaseUrl(url, 'production');
        expect(res.isValid).toBe(true);
        expect(res.error).toBeUndefined();
      }
    });

    it('preserves localhost and HTTP development workflows in development mode', () => {
      const devUrls = [
        'http://localhost:8000/api/v1',
        'http://127.0.0.1:8000/api/v1',
        'https://dev.thoughttrace.internal/api/v1',
      ];

      for (const url of devUrls) {
        const res = validateApiBaseUrl(url, 'development');
        expect(res.isValid).toBe(true);
      }
    });
  });

  describe('resolveApiBaseUrl integration', () => {
    const originalEnv = { ...import.meta.env };

    afterEach(() => {
      Object.assign(import.meta.env, originalEnv);
    });

    it('resolves and trims valid custom HTTPS URL without trailing slashes', () => {
      const resolved = resolveApiBaseUrl('https://api.production.school.org/api/v1///');
      expect(resolved).toBe('https://api.production.school.org/api/v1');
    });

    it('throws ApiError with configuration details when invalid in production', () => {
      (import.meta.env as Record<string, unknown>).MODE = 'production';
      (import.meta.env as Record<string, unknown>).PROD = true;
      expect(() => {
        resolveApiBaseUrl('http://insecure.dev/api/v1');
      }).toThrow(ApiError);
    });
  });
});

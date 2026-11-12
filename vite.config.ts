/// <reference types="vitest" />
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
import { validateApiBaseUrl } from './src/utils/envValidation';

/**
 * Build-time validation guard plugin.
 *
 * Enforces that production builds explicitly provide a valid, secure HTTPS
 * endpoint for VITE_API_BASE_URL. Fails the build immediately if the variable
 * is missing, malformed, insecure HTTP, or points to localhost.
 */
function productionBuildGuardPlugin(): Plugin {
  return {
    name: 'production-build-guard',
    configResolved(config) {
      if (config.command === 'build' && config.mode === 'production') {
        if (process.env.VITE_ALLOW_EMPTY_API_URL === 'true') {
          return;
        }
        const env = loadEnv(config.mode, process.cwd(), 'VITE_');
        const apiUrl = process.env.VITE_API_BASE_URL || env.VITE_API_BASE_URL;
        const validation = validateApiBaseUrl(apiUrl, 'production');
        if (!validation.isValid) {
          throw new Error(
            `\n\n[Production Build Guard Failed]\n${validation.error}\n` +
            `Production frontend builds require a secure HTTPS backend endpoint.\n` +
            `Example: VITE_API_BASE_URL=https://api.yourdomain.com/api/v1 npm run build\n\n`
          );
        }
      }
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), productionBuildGuardPlugin()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  optimizeDeps: {
    exclude: ['lucide-react'],
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
  },
});

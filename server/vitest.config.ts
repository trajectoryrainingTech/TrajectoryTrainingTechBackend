import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/**
 * Server test setup.
 *
 * The suites run with no MongoDB URI on purpose: the graceful "database not attached"
 * behaviour is what gets exercised. Public reads fall back to the shared blueprints,
 * writes answer 503, and every admin endpoint stays behind authentication.
 */
export default defineConfig({
  resolve: {
    alias: {
      // The shared modules are vendored into server/src/shared; point Vitest at them directly.
      '@trajectory/shared': fileURLToPath(new URL('./src/shared/index.ts', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    env: {
      NODE_ENV: 'test',
      MONGODB_URI: '',
      JWT_ACCESS_SECRET: 'test-access-secret-that-is-long-enough-to-pass',
      JWT_REFRESH_SECRET: 'test-refresh-secret-that-is-long-enough-to-pass',
      LOG_LEVEL: 'silent',
    },
  },
});

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globalSetup: ['./tests/global-setup.js'],
    setupFiles: ['./tests/setup-env.js'],
    // Testene deler én testdatabase, så filerne køres efter hinanden.
    fileParallelism: false,
    testTimeout: 20000,
    hookTimeout: 30000,
  },
});

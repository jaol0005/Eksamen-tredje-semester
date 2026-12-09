// Testene kører mod databasen madkastellet_test med FakeNetsGateway (R12, C11).
// Testfilerne kører én ad gangen, fordi de deler samme database.
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const here = dirname(fileURLToPath(import.meta.url));
const rootEnv = resolve(here, '../.env');

// I containeren kommer variablerne fra env_file (DB_HOST=db). Direkte på maskinen læses
// repoets .env, og databasen nås på localhost via den publicerede port.
const dbHostFromProcess = process.env.DB_HOST;
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
if (!dbHostFromProcess) process.env.DB_HOST = 'localhost';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.js'],
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 60_000,
    env: {
      NODE_ENV: 'test',
      // Faste testværdier, så testene ikke afhænger af .env's secrets.
      JWT_SECRET: 'test-jwt-secret',
      DAILY_THEME_SECRET: 'test-daily-theme-secret',
      NETS_SECRET_KEY: 'test-nets-secret-key',
      NETS_CHECKOUT_KEY: 'test-nets-checkout-key',
      NETS_WEBHOOK_AUTH: 'test-webhook-auth',
      PUBLIC_WEB_URL: 'http://localhost:8080',
      MOBILEPAY_MODE: 'simulated',
      CARD_CHECKOUT_MODE: 'embedded',
      SEED_USER_PASSWORD: 'test-seed-password',
    },
  },
});

import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const backendRoot = fileURLToPath(new URL('../..', import.meta.url));

function loadConfig(overrides = {}) {
  return spawnSync(process.execPath, ['--input-type=module', '-e', "import { config } from './src/config.js'; console.log(config.isInsecureLanDemo)"], {
    cwd: backendRoot,
    encoding: 'utf8',
    env: {
      PATH: process.env.PATH,
      NODE_ENV: 'development',
      DATABASE_URL: 'postgres://test:test@localhost/test',
      JWT_SECRET: 'unit-test-jwt-secret-with-more-than-32-characters',
      DAILY_THEME_SECRET: 'unit-test-daily-theme-secret-with-more-than-32-characters',
      PAYMENT_GATEWAY: 'nets_test',
      NETS_API_URL: 'https://test.api.dibspayment.eu',
      NETS_API_SECRET: 'sandbox-secret-placeholder',
      NETS_CHECKOUT_KEY: 'sandbox-checkout-placeholder',
      DEMO_PASSWORD: 'unit-test-demo-password',
      PUBLIC_WEB_URL: 'http://192.168.0.38:8080',
      WEB_ORIGIN: 'http://192.168.0.38:8080',
      LAN_WEB_HOST: '192.168.0.38',
      ...overrides,
    },
  });
}

describe('LAN HTTP development guard', () => {
  it('allows only the configured private origin with Nets Sandbox in development', () => {
    const result = loadConfig();
    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe('true');
  });

  it('keeps localhost and the one LAN origin available together in development', () => {
    const result = loadConfig({
      PUBLIC_WEB_URL: 'http://localhost:8080',
      WEB_ORIGIN: 'http://localhost:8080,http://192.168.0.38:8080',
    });
    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe('true');
  });

  it('rejects the private HTTP origin outside development', () => {
    const result = loadConfig({ NODE_ENV: 'production' });
    expect(result.status).not.toBe(0);
  });

  it('rejects the private HTTP origin with FakePaymentGateway', () => {
    const result = loadConfig({ PAYMENT_GATEWAY: 'fake' });
    expect(result.status).not.toBe(0);
  });

  it('rejects another private IP even in development with Nets Sandbox', () => {
    const result = loadConfig({
      PUBLIC_WEB_URL: 'http://192.168.0.39:8080',
      WEB_ORIGIN: 'http://192.168.0.39:8080',
    });
    expect(result.status).not.toBe(0);
  });

  it('allows a group member to configure their own private IPv4 address', () => {
    const result = loadConfig({
      LAN_WEB_HOST: '10.0.0.27',
      PUBLIC_WEB_URL: 'http://localhost:8080',
      WEB_ORIGIN: 'http://localhost:8080,http://10.0.0.27:8080',
    });
    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe('true');
  });

  it('rejects a public address as the configurable LAN host', () => {
    const result = loadConfig({ LAN_WEB_HOST: '8.8.8.8' });
    expect(result.status).not.toBe(0);
  });
});

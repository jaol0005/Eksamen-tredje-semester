import 'dotenv/config';
import { z } from 'zod';

const configSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().url(),
  DB_STATEMENT_TIMEOUT_MS: z.coerce.number().int().positive().default(5000),
  DB_CONNECT_TIMEOUT_MS: z.coerce.number().int().positive().default(3000),
  JWT_SECRET: z.string().min(32),
  DAILY_THEME_SECRET: z.string().min(32),
  PAYMENT_GATEWAY: z.enum(['fake', 'nets_test']).default('fake'),
  NETS_API_URL: z.string().url().default('https://test.api.dibspayment.eu'),
  NETS_API_SECRET: z.string().optional().default(''),
  NETS_CHECKOUT_KEY: z.string().optional().default(''),
  NETS_WEBHOOK_AUTH: z.string().optional().default(''),
  NETS_TIMEOUT_MS: z.coerce.number().int().positive().default(10000),
  PUBLIC_WEB_URL: z.string().url().default('http://localhost:8080'),
  WEB_ORIGIN: z.string().url().default('http://localhost:8080'),
  SMTP_URL: z.string().optional().default(''),
  TABLEAU_READER_PASSWORD: z.string().optional().default(''),
  DEMO_PASSWORD: z.string().min(12).optional().default('lokal-demo-skift-mig-2026'),
  RUN_JOBS: z.enum(['true', 'false']).default('true').transform((value) => value === 'true'),
  SEED_ON_START: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
});

const result = configSchema.safeParse(process.env);
if (!result.success) {
  const issues = result.error.issues.map(({ path, message }) => `${path.join('.')}: ${message}`);
  throw new Error(`Ugyldig miljøkonfiguration:\n${issues.join('\n')}`);
}

const values = result.data;
if (values.PAYMENT_GATEWAY === 'nets_test' && (!values.NETS_API_SECRET || !values.NETS_CHECKOUT_KEY)) {
  throw new Error('NETS_API_SECRET og NETS_CHECKOUT_KEY kræves med PAYMENT_GATEWAY=nets_test.');
}
if (values.PAYMENT_GATEWAY === 'nets_test') {
  if (values.DEMO_PASSWORD === 'lokal-demo-skift-mig-2026' || values.DEMO_PASSWORD.length < 16) {
    throw new Error('Nets-demo kræver en unik DEMO_PASSWORD på mindst 16 tegn; standardadgangskoden er blokeret.');
  }
  const netsApiUrl = new URL(values.NETS_API_URL);
  if (netsApiUrl.protocol !== 'https:' || netsApiUrl.hostname !== 'test.api.dibspayment.eu' || netsApiUrl.pathname !== '/' || netsApiUrl.search || netsApiUrl.hash) {
    throw new Error('NetsGateway accepterer kun HTTPS-test-endpointet https://test.api.dibspayment.eu; produktionsendpoints er blokeret.');
  }
  const publicUrl = new URL(values.PUBLIC_WEB_URL);
  if (publicUrl.protocol !== 'https:' && !(publicUrl.protocol === 'http:' && publicUrl.hostname === 'localhost')) {
    throw new Error('Nets-test kræver localhost eller en HTTPS-adresse.');
  }
  if (values.NETS_WEBHOOK_AUTH && !/^[a-zA-Z0-9]{8,64}$/.test(values.NETS_WEBHOOK_AUTH)) {
    throw new Error('NETS_WEBHOOK_AUTH skal være 8–64 alfanumeriske tegn ifølge Nets-kontrakten.');
  }
  if (values.WEB_ORIGIN !== values.PUBLIC_WEB_URL) {
    throw new Error('WEB_ORIGIN skal svare præcist til PUBLIC_WEB_URL i Nets-testmiljøet.');
  }
}
if (values.NODE_ENV === 'production' && values.SEED_ON_START) {
  throw new Error('SEED_ON_START må ikke være aktiveret i production.');
}

export const config = Object.freeze({
  ...values,
  isProduction: values.NODE_ENV === 'production',
  isTest: values.NODE_ENV === 'test',
});

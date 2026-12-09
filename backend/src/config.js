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
if (values.PAYMENT_GATEWAY === 'nets_test' && (!values.NETS_API_SECRET || !values.NETS_WEBHOOK_AUTH)) {
  throw new Error('NETS_API_SECRET og NETS_WEBHOOK_AUTH kræves med PAYMENT_GATEWAY=nets_test.');
}
if (values.PAYMENT_GATEWAY === 'nets_test') {
  if (new URL(values.NETS_API_URL).hostname !== 'test.api.dibspayment.eu') {
    throw new Error('NetsGateway accepterer kun Nets/Nexi test-endpointet; produktionsendpoints er blokeret.');
  }
  if (new URL(values.PUBLIC_WEB_URL).protocol !== 'https:') {
    throw new Error('Nets-testbetaling kræver en HTTPS-returadresse.');
  }
  if (!/^[a-zA-Z0-9]{8,64}$/.test(values.NETS_WEBHOOK_AUTH)) {
    throw new Error('NETS_WEBHOOK_AUTH skal være 8–64 alfanumeriske tegn ifølge Nets-kontrakten.');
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

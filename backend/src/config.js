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
  WEB_ORIGIN: z.string().default('http://localhost:8080'),
  LAN_WEB_HOST: z.string().optional().default(''),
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
const isPrivateIpv4 = (value) => {
  const octets = value.split('.').map(Number);
  if (octets.length !== 4 || octets.some((part, index) => !/^\d{1,3}$/.test(value.split('.')[index]) || part < 0 || part > 255)) return false;
  return octets[0] === 10
    || (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31)
    || (octets[0] === 192 && octets[1] === 168);
};
if (values.LAN_WEB_HOST && !isPrivateIpv4(values.LAN_WEB_HOST)) {
  throw new Error('LAN_WEB_HOST skal være en privat IPv4-adresse (RFC 1918).');
}
const isLanHttpDemoUrl = (value) => {
  const url = new URL(value);
  return Boolean(values.LAN_WEB_HOST) && url.protocol === 'http:' && url.hostname === values.LAN_WEB_HOST && url.port === '8080'
    && !url.username && !url.password && !url.search && !url.hash;
};
const webOrigins = [...new Set(values.WEB_ORIGIN.split(',').map((origin) => origin.trim()).filter(Boolean).map((origin) => new URL(origin).origin))];
const lanHttpOrigin = values.LAN_WEB_HOST ? `http://${values.LAN_WEB_HOST}:8080` : '';
const hasLanHttpOrigin = webOrigins.some((origin) => {
  const url = new URL(origin);
  return url.protocol === 'http:' && url.hostname !== 'localhost';
});
const isInsecureLanDemo = values.NODE_ENV === 'development'
  && values.PAYMENT_GATEWAY === 'nets_test'
  && Boolean(lanHttpOrigin)
  && (isLanHttpDemoUrl(values.PUBLIC_WEB_URL) || webOrigins.includes(lanHttpOrigin));
if ((isLanHttpDemoUrl(values.PUBLIC_WEB_URL) || hasLanHttpOrigin) && !isInsecureLanDemo) {
  throw new Error('LAN-HTTP er kun tilladt på den konfigurerede private LAN_WEB_HOST i development med Nets Sandbox.');
}
if (hasLanHttpOrigin && webOrigins.some((origin) => origin !== lanHttpOrigin && new URL(origin).protocol === 'http:' && new URL(origin).hostname !== 'localhost')) {
  throw new Error('WEB_ORIGIN må kun indeholde den ene konfigurerede LAN-HTTP-adresse.');
}
if (values.NODE_ENV !== 'development' && webOrigins.length !== 1) {
  throw new Error('WEB_ORIGIN skal indeholde præcis én origin uden for development.');
}
if (webOrigins.length === 0 || webOrigins.some((origin) => {
  try { return new URL(origin).origin !== origin; } catch { return true; }
})) throw new Error('WEB_ORIGIN skal indeholde gyldige origins adskilt med komma.');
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
  if (publicUrl.protocol !== 'https:' && !(publicUrl.protocol === 'http:' && publicUrl.hostname === 'localhost') && !isInsecureLanDemo) {
    throw new Error('Nets-test kræver localhost eller en HTTPS-adresse.');
  }
  if (values.NETS_WEBHOOK_AUTH && !/^[a-zA-Z0-9]{8,64}$/.test(values.NETS_WEBHOOK_AUTH)) {
    throw new Error('NETS_WEBHOOK_AUTH skal være 8–64 alfanumeriske tegn ifølge Nets-kontrakten.');
  }
  if (!webOrigins.includes(new URL(values.PUBLIC_WEB_URL).origin)) {
    throw new Error('WEB_ORIGIN skal svare præcist til PUBLIC_WEB_URL i Nets-testmiljøet.');
  }
}
if (values.NODE_ENV === 'production' && values.SEED_ON_START) {
  throw new Error('SEED_ON_START må ikke være aktiveret i production.');
}

export const config = Object.freeze({
  ...values,
  isInsecureLanDemo,
  WEB_ORIGINS: webOrigins,
  isProduction: values.NODE_ENV === 'production',
  isTest: values.NODE_ENV === 'test',
});

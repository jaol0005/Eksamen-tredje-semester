// Konfiguration pr. miljø via miljøvariabler (C10). Valideres ved opstart, så en manglende
// hemmelighed giver en tydelig fejl i stedet for en halv opstart.
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(3000),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET skal være mindst 16 tegn'),
  JWT_EXPIRES_IN: z.string().default('12h'),
  PAYMENT_GATEWAY: z.enum(['nets', 'fake']).default('fake'),
  NETS_API_URL: z.string().url().default('https://test.api.dibspayment.eu'),
  NETS_SECRET_KEY: z.string().default(''),
  NETS_CHECKOUT_KEY: z.string().default(''),
  NETS_WEBHOOK_AUTH: z.string().default(''),
  NETS_TIMEOUT_MS: z.coerce.number().int().positive().default(10000),
  DB_STATEMENT_TIMEOUT_MS: z.coerce.number().int().positive().default(5000),
  DB_CONNECT_TIMEOUT_MS: z.coerce.number().int().positive().default(3000),
  DAILY_THEME_SECRET: z.string().min(8, 'DAILY_THEME_SECRET skal være mindst 8 tegn'),
  PUBLIC_WEB_URL: z.string().url().default('http://localhost:8080'),
  PUBLIC_API_URL: z.string().url().optional(),
  SMTP_URL: z.string().default('smtp://mail:1025'),
  MAIL_FROM: z.string().default('Madkastellet <no-reply@madkastellet.test>'),
  TABLEAU_READER_PASSWORD: z.string().optional(),
  // Ugens menu: 'fake' bruger faste testretter, 'api' henter fra MENU_API_URL hver søndag.
  MENU_SOURCE: z.enum(['fake', 'api']).default('fake'),
  MENU_API_URL: z.string().url().optional(),
  MENU_TIMEOUT_MS: z.coerce.number().int().positive().default(10000),
  RUN_JOBS: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  SEED_ON_START: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  LOG_LEVEL: z.string().default('info'),
});

export function loadConfig(env = process.env) {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const msg = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Ugyldig konfiguration: ${msg}`);
  }
  const cfg = parsed.data;
  if (cfg.PAYMENT_GATEWAY === 'nets' && !cfg.NETS_SECRET_KEY) {
    throw new Error('Ugyldig konfiguration: NETS_SECRET_KEY mangler, når PAYMENT_GATEWAY=nets');
  }
  if (cfg.MENU_SOURCE === 'api' && !cfg.MENU_API_URL) {
    throw new Error('Ugyldig konfiguration: MENU_API_URL mangler, når MENU_SOURCE=api');
  }
  cfg.PUBLIC_API_URL ??= `${cfg.PUBLIC_WEB_URL.replace(/\/$/, '')}/api`;
  return Object.freeze(cfg);
}

let cached;
export function config() {
  cached ??= loadConfig();
  return cached;
}

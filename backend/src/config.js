// Miljøvariabler valideret med zod (C7, C10). Alle variabler står i .env.example.
import { z } from 'zod';

const PLACEHOLDER = 'change-me';

// Secrets, som API'et ikke må starte med i production, hvis de stadig er pladsholderen.
const SECRET_KEYS = [
  'POSTGRES_PASSWORD',
  'JWT_SECRET',
  'DAILY_THEME_SECRET',
  'NETS_SECRET_KEY',
  'NETS_CHECKOUT_KEY',
  'NETS_WEBHOOK_AUTH',
  'SEED_USER_PASSWORD',
  'TABLEAU_READER_PASSWORD',
];

const bool = z
  .enum(['true', 'false'])
  .default('false')
  .transform((v) => v === 'true');

const int = (def) => z.coerce.number().int().positive().default(def);

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: int(3000),
  PUBLIC_WEB_URL: z.url().default('http://localhost:8080'),

  POSTGRES_USER: z.string().min(1),
  POSTGRES_PASSWORD: z.string().min(1),
  POSTGRES_DB: z.string().min(1),
  DB_HOST: z.string().min(1).default('db'),
  DB_PORT: int(5432),
  DB_CONNECT_TIMEOUT_MS: int(3000),
  DB_STATEMENT_TIMEOUT_MS: int(5000),
  DB_LOCK_TIMEOUT_MS: int(2000),
  TABLEAU_READER_PASSWORD: z.string().min(1).optional(),

  JWT_SECRET: z.string().min(1),
  DAILY_THEME_SECRET: z.string().min(1),

  NETS_API_URL: z.url().default('https://test.api.dibspayment.eu'),
  NETS_SECRET_KEY: z.string().min(1),
  NETS_CHECKOUT_KEY: z.string().min(1),
  NETS_WEBHOOK_AUTH: z.string().min(1),
  NETS_TIMEOUT_MS: int(8000),
  CARD_CHECKOUT_MODE: z.enum(['embedded', 'hosted']).default('embedded'),

  CARD_GATEWAY: z.enum(['nets', 'fake']).default('nets'),
  MOBILEPAY_MODE: z.enum(['simulated', 'nets']).default('simulated'),
  PENDING_EXPIRY_MINUTES: int(15),

  SMTP_HOST: z.string().min(1).default('mail'),
  SMTP_PORT: int(1025),
  MAIL_FROM: z.string().min(1).default('Madkastellet <no-reply@madkastellet.test>'),

  SEED_ON_START: bool,
  SEED_USER_PASSWORD: z.string().min(1).optional(),
});

export class ConfigError extends Error {}

/**
 * Læser og validerer miljøet. Kaster ConfigError med en dansk forklaring.
 * @param {Record<string, string | undefined>} env
 */
export function loadConfig(env = process.env) {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
    throw new ConfigError(`Ugyldig konfiguration i .env:\n${lines.join('\n')}`);
  }
  const config = { ...parsed.data };

  if (config.NODE_ENV === 'production') {
    const placeholders = SECRET_KEYS.filter((k) => config[k] === PLACEHOLDER);
    if (placeholders.length > 0) {
      throw new ConfigError(
        `API'et starter ikke i production med pladsholderværdien "${PLACEHOLDER}": ${placeholders.join(', ')}`,
      );
    }
  }

  if (config.NODE_ENV === 'test') {
    // Testene kører altid mod FakeNetsGateway og testdatabasen (R12).
    config.CARD_GATEWAY = 'fake';
    config.POSTGRES_DB = 'madkastellet_test';
  }

  return Object.freeze(config);
}

// Logning uden adgangskoder, tokens og andre følsomme oplysninger (C7).
import pino from 'pino';

export const redactPaths = [
  'req.headers.authorization',
  'req.headers.cookie',
  'headers.authorization',
  'authorization',
  'password',
  'token',
  '*.password',
  '*.token',
  '*.passwordHash',
  '*.password_hash',
  'body.password',
  'body.token',
];

export const logger = pino({
  level: process.env.LOG_LEVEL ?? 'info',
  redact: { paths: redactPaths, censor: '[skjult]' },
  timestamp: pino.stdTimeFunctions.isoTime,
});

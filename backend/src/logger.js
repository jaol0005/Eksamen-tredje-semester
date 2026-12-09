// pino (JSON) med tid på hver linje. Secrets og personfølsomme felter fjernes (C7, C10).
import pino from 'pino';

export const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'headers.authorization',
  '*.password',
  '*.token',
  '*.phoneNumber',
  '*.workEmailToken',
  'password',
  'token',
  'phoneNumber',
  'workEmailToken',
];

/**
 * @param {{ level?: string, stream?: import('node:stream').Writable }} [options]
 */
export function createLogger({ level = 'info', stream } = {}) {
  return pino(
    {
      level,
      redact: { paths: REDACT_PATHS, censor: '[fjernet]' },
      timestamp: pino.stdTimeFunctions.isoTime,
      base: { service: 'madkastellet-api' },
    },
    stream,
  );
}

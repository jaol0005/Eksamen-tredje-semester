import pino from 'pino';
import { config } from '../config.js';

export const logger = pino({
  level: config.LOG_LEVEL,
  redact: {
    paths: [
      'req.headers.authorization', 'req.headers.cookie', 'req.headers["x-csrf-token"]',
      'req.body.password', 'req.body.token', 'req.body.card', 'NETS_API_SECRET', 'NETS_WEBHOOK_AUTH',
      '*.password', '*.token', '*.secret', '*.authorization', '*.cookie',
    ],
    censor: '[REDACTED]',
  },
  timestamp: pino.stdTimeFunctions.isoTime,
});

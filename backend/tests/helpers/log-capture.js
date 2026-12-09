// Opsamler pino-output i hukommelsen, så testene kan tjekke loggen (C7, C10).
import { Writable } from 'node:stream';
import { createLogger } from '../../src/logger.js';

export function createLogCapture() {
  const lines = [];
  const stream = new Writable({
    write(chunk, _enc, cb) {
      for (const line of chunk.toString().split('\n')) {
        if (line.trim()) lines.push(line);
      }
      cb();
    },
  });
  const logger = createLogger({ level: 'debug', stream });
  return {
    logger,
    lines,
    /** Hele loggen som én tekst (til "findes ikke i loggen"-tjek). */
    text: () => lines.join('\n'),
    /** Linjerne som objekter. */
    entries: () => lines.map((l) => JSON.parse(l)),
    clear: () => lines.splice(0, lines.length),
  };
}

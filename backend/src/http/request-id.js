// Hver forespørgsel får et id, som står i svaret (X-Request-Id), i fejlsvar og i loggen (C10).
import { randomUUID } from 'node:crypto';

export function requestId(req, res, next) {
  req.id = randomUUID();
  res.setHeader('X-Request-Id', req.id);
  next();
}

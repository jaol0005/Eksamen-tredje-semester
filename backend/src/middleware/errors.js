// Fælles fejlformat {code, message, details?} med danske beskeder: hvad gik galt, og hvad
// brugeren skal gøre nu (FR-031, C4, C8).
import { logger } from '../lib/logger.js';

export class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const errors = {
  badRequest: (message = 'Forespørgslen er ugyldig. Ret felterne og prøv igen.', details) =>
    new AppError(400, 'VALIDATION_ERROR', message, details),
  unauthorized: (message = 'Du er ikke logget ind, eller dit login er udløbet. Log ind igen.') =>
    new AppError(401, 'UNAUTHORIZED', message),
  forbidden: (message = 'Du har ikke adgang til denne funktion med din rolle.') =>
    new AppError(403, 'FORBIDDEN', message),
  notFound: (message = 'Det, du leder efter, findes ikke. Gå tilbage og prøv igen.') =>
    new AppError(404, 'NOT_FOUND', message),
  conflict: (code, message) => new AppError(409, code, message),
  gone: (code, message) => new AppError(410, code, message),
  unprocessable: (code, message) => new AppError(422, code, message),
  badGateway: (message = 'Betalingen kunne ikke startes hos Nets. Prøv igen om lidt.') =>
    new AppError(502, 'GATEWAY_ERROR', message),
  gatewayTimeout: (message = 'Nets svarede ikke i tide. Betalingen afventer; prøv igen om lidt.') =>
    new AppError(504, 'GATEWAY_TIMEOUT', message),
  unavailable: (message = 'Systemet svarer ikke lige nu. Vent et øjeblik, og prøv igen.') =>
    new AppError(503, 'SERVICE_UNAVAILABLE', message),
};

// Fejl fra PostgreSQL, der betyder "databasen svarede ikke" (statement_timeout, forbindelse).
function isDbUnavailable(err) {
  return (
    err?.code === '57014' ||
    err?.code === '57P01' ||
    err?.code === 'ECONNREFUSED' ||
    /timeout exceeded when trying to connect|Connection terminated/i.test(err?.message ?? '')
  );
}

export function notFoundHandler(req, res, next) {
  next(errors.notFound('Adressen findes ikke i API\'et.'));
}

export function errorHandler(err, req, res, next) {
  let e = err;
  if (err?.type === 'entity.parse.failed') {
    e = errors.badRequest('Forespørgslen er ikke gyldig JSON. Ret den og prøv igen.');
  } else if (isDbUnavailable(err)) {
    logger.error({ err: { code: err.code, message: err.message }, path: req.path }, 'Databasen svarede ikke');
    e = errors.unavailable();
  } else if (!(err instanceof AppError)) {
    logger.error({ err, path: req.path }, 'Uventet fejl');
    e = new AppError(500, 'INTERNAL_ERROR', 'Der skete en uventet fejl. Prøv igen, og kontakt kantinen, hvis det fortsætter.');
  }
  const body = { code: e.code, message: e.message };
  if (e.details) body.details = e.details;
  res.status(e.status).json(body);
}

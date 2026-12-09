// Fælles fejlformat fra kontrakten: { code, message, details?, requestId } med danske
// beskeder, der siger, hvad der gik galt, og hvad brugeren kan gøre nu (FR-025, C8, C10).

export class AppError extends Error {
  /**
   * @param {number} status HTTP-status
   * @param {string} code Værdi fra Error.code i kontrakten
   * @param {string} message Dansk besked til brugeren
   * @param {{ details?: {field: string, message: string}[], extra?: Record<string, unknown>, cause?: unknown }} [options]
   */
  constructor(status, code, message, options = {}) {
    super(message, options.cause ? { cause: options.cause } : undefined);
    this.name = new.target.name;
    this.status = status;
    this.code = code;
    this.details = options.details;
    this.extra = options.extra;
  }
}

export class ValidationError extends AppError {
  constructor(
    message = 'Nogle af oplysningerne er ugyldige. Ret felterne, og prøv igen.',
    details,
  ) {
    super(400, 'VALIDATION_ERROR', message, { details });
  }
}

export class UnauthenticatedError extends AppError {
  constructor(message = 'Du er ikke logget ind, eller dit login er udløbet. Log ind igen.') {
    super(401, 'UNAUTHENTICATED', message);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Du har ikke adgang til denne funktion med din rolle.') {
    super(403, 'FORBIDDEN', message);
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Det, du leder efter, findes ikke. Gå tilbage, og prøv igen.') {
    super(404, 'NOT_FOUND', message);
  }
}

/** 409 med en af kontraktens koder (CONFLICT, INACTIVE, PAYMENT_PENDING, ALREADY_SETTLED …). */
export class ConflictError extends AppError {
  constructor(code, message, extra) {
    super(409, code, message, { extra });
  }
}

/** 410 (RECEIPT_EXPIRED, LINK_EXPIRED). */
export class GoneError extends AppError {
  constructor(code, message) {
    super(410, code, message);
  }
}

export class DatabaseUnavailableError extends AppError {
  constructor(
    message = 'Systemet svarer ikke lige nu. Vent et øjeblik, og prøv igen.',
    options = {},
  ) {
    super(503, 'SERVICE_UNAVAILABLE', message, options);
  }
}

export class GatewayTimeoutError extends AppError {
  constructor(
    message = 'Betalingsudbyderen svarede ikke i tide. Betalingen afventer – tjek status om lidt, eller annullér den.',
    options = {},
  ) {
    super(504, 'GATEWAY_TIMEOUT', message, options);
  }
}

export class GatewayError extends AppError {
  constructor(
    message = 'Betalingsudbyderen afviste forespørgslen. Prøv igen, eller vælg en anden betalingsmetode.',
    options = {},
  ) {
    super(502, 'GATEWAY_ERROR', message, options);
  }
}

/** Svar for ukendte /api-adresser. */
export function notFoundHandler(_req, _res, next) {
  next(new NotFoundError("Adressen findes ikke i API'et."));
}

/** Express-fejlhandler: alle fejl svares i kontraktens Error-format. */
export function errorHandler(err, req, res, _next) {
  let error = err;

  // Ugyldig JSON i body (express.json)
  if (err?.type === 'entity.parse.failed') {
    error = new ValidationError('Forespørgslen er ikke gyldig JSON. Ret indholdet, og prøv igen.');
  } else if (err?.type === 'entity.too.large') {
    error = new ValidationError('Forespørgslen er for stor.');
  }

  if (!(error instanceof AppError)) {
    req.log?.error({ err, requestId: req.id }, 'Uventet fejl');
    error = new AppError(500, 'INTERNAL_ERROR', 'Der opstod en uventet fejl. Prøv igen om lidt.');
  } else if (error.status >= 500) {
    req.log?.error(
      { err: error, requestId: req.id, paymentId: error.extra?.paymentId },
      error.message,
    );
  }

  const body = {
    code: error.code,
    message: error.message,
    ...(error.details?.length ? { details: error.details } : {}),
    ...(error.extra ?? {}),
    requestId: req.id,
  };
  // paymentId bruges kun i loggen
  delete body.paymentId;
  res.status(error.status).json(body);
}

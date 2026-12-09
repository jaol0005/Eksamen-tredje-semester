export class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (message, details) => new AppError(400, 'INVALID_REQUEST', message, details);
export const unauthorized = () => new AppError(401, 'UNAUTHORIZED', 'Log ind for at fortsætte.');
export const forbidden = () => new AppError(403, 'FORBIDDEN', 'Du har ikke adgang til denne handling.');
export const notFound = () => new AppError(404, 'NOT_FOUND', 'Det ønskede indhold blev ikke fundet.');
export const conflict = (message) => new AppError(409, 'CONFLICT', message);

export function errorHandler(error, _request, response, _next) {
  const status = Number.isInteger(error.status) ? error.status : 500;
  if (status >= 500) response.app.locals.logger.error({ err: error }, 'Uventet serverfejl');
  response.status(status).json({
    code: status >= 500 ? 'INTERNAL_ERROR' : error.code ?? 'REQUEST_FAILED',
    message: status >= 500 ? 'Der opstod en fejl. Prøv igen senere.' : error.message,
    ...(error.details ? { details: error.details } : {}),
  });
}

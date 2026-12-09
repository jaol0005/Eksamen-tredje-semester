// Validering af input med zod. Objekter skal være .strict(), så ukendte felter
// (fx price, amountOre eller guestType) giver 400 VALIDATION_ERROR (FR-004, FR-007, R8).
import { ValidationError } from './errors.js';

// Felter, som klienten aldrig må sende, fordi serveren selv bestemmer dem (FR-007).
const SERVER_OWNED = new Set([
  'price',
  'amount',
  'amountOre',
  'guestType',
  'confirmedGuestType',
  'role',
  'status',
]);

function danishMessage(issue) {
  switch (issue.code) {
    case 'invalid_type':
      return issue.input === undefined ? 'Feltet skal udfyldes.' : 'Feltet har en forkert type.';
    case 'too_small':
      if (issue.origin === 'string') {
        return issue.minimum === 1
          ? 'Feltet må ikke være tomt.'
          : `Skal være mindst ${issue.minimum} tegn.`;
      }
      if (issue.origin === 'array') return `Skal have mindst ${issue.minimum} element(er).`;
      return `Skal være mindst ${issue.minimum}.`;
    case 'too_big':
      if (issue.origin === 'string') return `Må højst være ${issue.maximum} tegn.`;
      if (issue.origin === 'array') return `Må højst have ${issue.maximum} element(er).`;
      return `Må højst være ${issue.maximum}.`;
    case 'invalid_format':
      if (issue.format === 'email') return 'Skal være en gyldig mailadresse.';
      if (issue.format === 'uuid') return 'Skal være et gyldigt id (uuid).';
      if (issue.format === 'url') return 'Skal være en gyldig adresse.';
      return 'Feltet har et ugyldigt format.';
    case 'invalid_value':
      return `Skal være en af: ${issue.values.map((v) => JSON.stringify(v)).join(', ')}.`;
    case 'invalid_union':
      return 'Feltet passer ikke til nogen af de tilladte former.';
    default:
      return issue.message || 'Ugyldig værdi.';
  }
}

function toDetails(issues, prefix) {
  const details = [];
  for (const issue of issues) {
    const path = [prefix, ...issue.path].filter((p) => p !== undefined && p !== '').join('.');
    if (issue.code === 'unrecognized_keys') {
      for (const key of issue.keys) {
        const field = [path, key].filter(Boolean).join('.');
        details.push({
          field,
          message: SERVER_OWNED.has(key)
            ? `Feltet "${key}" bestemmes af serveren og må ikke sendes.`
            : `Feltet "${key}" er ikke tilladt.`,
        });
      }
    } else {
      details.push({ field: path, message: danishMessage(issue) });
    }
  }
  return details;
}

/**
 * Middleware, der validerer dele af forespørgslen. Gyldige værdier erstatter de rå
 * (req.body, req.validated.query, req.validated.params, req.validated.headers).
 * @param {{ body?: import('zod').ZodType, query?: import('zod').ZodType, params?: import('zod').ZodType, headers?: import('zod').ZodType }} schemas
 */
export function validate(schemas) {
  return (req, _res, next) => {
    const details = [];
    req.validated ??= {};
    for (const part of ['params', 'headers', 'query', 'body']) {
      const schema = schemas[part];
      if (!schema) continue;
      const input = part === 'body' ? (req.body ?? {}) : req[part];
      const result = schema.safeParse(input);
      if (!result.success) {
        details.push(...toDetails(result.error.issues, part === 'body' ? '' : part));
      } else if (part === 'body') {
        req.body = result.data;
      } else {
        req.validated[part] = result.data;
      }
    }
    if (details.length > 0) return next(new ValidationError(undefined, details));
    next();
  };
}

/**
 * Validerer en værdi direkte (fx når skemaet afhænger af data). Kaster ValidationError.
 * @template T
 * @param {import('zod').ZodType<T>} schema
 * @param {unknown} input
 * @param {string} [message] dansk besked i stedet for standardbeskeden
 * @returns {T}
 */
export function parseOrThrow(schema, input, message) {
  const result = schema.safeParse(input ?? {});
  if (!result.success) throw new ValidationError(message, toDetails(result.error.issues, ''));
  return result.data;
}

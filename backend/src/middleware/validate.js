// Validering på serveren med zod strict(): ukendte felter (fx price, amount, guestType) → 400
// med en dansk besked pr. felt (FR-004, FR-030, C5, C7).
import { z } from 'zod';
import { errors } from './errors.js';

function danishMessage(issue) {
  switch (issue.code) {
    case 'unrecognized_keys':
      return `Feltet ${issue.keys.join(', ')} er ikke tilladt. Prisen og gæstetypen beregnes af systemet.`;
    case 'invalid_type':
      return issue.input === undefined ? 'Feltet skal udfyldes.' : 'Feltet har en forkert type.';
    case 'too_small':
      return issue.origin === 'string' ? `Skal være mindst ${issue.minimum} tegn.` : `Skal være mindst ${issue.minimum}.`;
    case 'too_big':
      return `Må højst være ${issue.maximum}.`;
    case 'invalid_format':
      if (issue.format === 'email') return 'Skriv en gyldig mailadresse.';
      if (issue.format === 'uuid') return 'Ugyldigt id.';
      return 'Feltet har et ugyldigt format.';
    case 'invalid_value':
      return `Ugyldig værdi. Mulige værdier: ${issue.values?.join(', ')}.`;
    default:
      return issue.message || 'Ugyldig værdi.';
  }
}

export function toDetails(zodError) {
  return zodError.issues.map((issue) => ({
    field: issue.code === 'unrecognized_keys' ? [...issue.path, ...issue.keys].join('.') : issue.path.join('.') || '(body)',
    message: danishMessage(issue),
  }));
}

/** validate({ body, query, params }) – hver del er et zod-skema. Det validerede resultat lægges på req.valid. */
export function validate(schemas) {
  return (req, res, next) => {
    req.valid = {};
    for (const part of ['params', 'query', 'body']) {
      if (!schemas[part]) continue;
      const result = schemas[part].safeParse(req[part] ?? {});
      if (!result.success) {
        const details = toDetails(result.error);
        return next(errors.badRequest(`Forespørgslen er ugyldig: ${details.map((d) => `${d.field}: ${d.message}`).join(' ')}`, details));
      }
      req.valid[part] = result.data;
    }
    return next();
  };
}

export const uuid = () => z.uuid();
export const idParams = z.object({ id: z.uuid() }).strict();

// Validerer svar mod backend/openapi.yaml (kontrakten mellem frontend og backend, C8).
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { expect } from 'vitest';
import { loadOpenApi } from '../../src/app.js';

const doc = loadOpenApi();
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema(doc, 'openapi');

const esc = (s) => s.replaceAll('~', '~0').replaceAll('/', '~1');

/** Tjekker, at status er dokumenteret for path/metode, og at body matcher skemaet. */
export function expectMatchesContract(res, method, path) {
  const op = doc.paths[path]?.[method];
  if (!op) throw new Error(`${method.toUpperCase()} ${path} findes ikke i openapi.yaml`);
  const status = String(res.status);
  let response = op.responses[status];
  expect(response, `Status ${status} er ikke dokumenteret for ${method.toUpperCase()} ${path}`).toBeDefined();
  let pointer = `openapi#/paths/${esc(path)}/${method}/responses/${status}`;
  if (response.$ref) {
    pointer = `openapi${response.$ref}`;
    response = response.$ref
      .split('/')
      .slice(1)
      .reduce((o, k) => o[k], doc);
  }
  const schema = response.content?.['application/json']?.schema;
  if (!schema) return;
  const validate = ajv.getSchema(`${pointer}/content/application~1json/schema`);
  const ok = validate(res.body);
  expect(ok, `${method.toUpperCase()} ${path} ${status}: ${ajv.errorsText(validate.errors)}`).toBe(true);
}

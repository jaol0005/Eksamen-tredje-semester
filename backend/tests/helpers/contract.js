// Validerer API-svar mod backend/openapi.yaml med ajv (OpenAPI 3.1 = JSON Schema 2020-12; C8).
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { parse } from 'yaml';

const specPath = resolve(dirname(fileURLToPath(import.meta.url)), '../../openapi.yaml');
export const openapi = parse(readFileSync(specPath, 'utf8'));

const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema({ $id: 'openapi.json', components: openapi.components });

// Referencer i paths peger på '#/components/…' i hele dokumentet.
function rewriteRefs(node) {
  if (Array.isArray(node)) return node.map(rewriteRefs);
  if (node && typeof node === 'object') {
    return Object.fromEntries(
      Object.entries(node).map(([k, v]) => [
        k,
        k === '$ref' && typeof v === 'string' && v.startsWith('#/')
          ? `openapi.json${v}`
          : rewriteRefs(v),
      ]),
    );
  }
  return node;
}

function resolveRef(node) {
  if (node?.$ref?.startsWith('#/')) {
    return node.$ref
      .slice(2)
      .split('/')
      .reduce((acc, key) => acc?.[key], openapi);
  }
  return node;
}

const cache = new Map();

/** Svarets schema for path-skabelon, metode og status, eller null, hvis det ikke har JSON-indhold. */
export function responseSchema(method, pathTemplate, status) {
  const operation = openapi.paths?.[pathTemplate]?.[method.toLowerCase()];
  if (!operation) throw new Error(`Kontrakten har ikke ${method.toUpperCase()} ${pathTemplate}`);
  const response = resolveRef(operation.responses?.[String(status)]);
  if (!response) {
    throw new Error(
      `Kontrakten har ikke status ${status} for ${method.toUpperCase()} ${pathTemplate}`,
    );
  }
  return response.content?.['application/json']?.schema ?? null;
}

/**
 * Validerer et supertest-svar mod kontrakten. Giver en liste med fejl (tom, når svaret er gyldigt).
 * @param {{ status: number, body: unknown }} res
 * @param {string} method
 * @param {string} pathTemplate fx '/lunch/purchases/{purchaseId}'
 */
export function contractErrors(res, method, pathTemplate) {
  let schema;
  try {
    schema = responseSchema(method, pathTemplate, res.status);
  } catch (err) {
    return [err.message];
  }
  if (!schema) return [];
  const key = `${method} ${pathTemplate} ${res.status}`;
  let validateFn = cache.get(key);
  if (!validateFn) {
    validateFn = ajv.compile(rewriteRefs(schema));
    cache.set(key, validateFn);
  }
  if (validateFn(res.body)) return [];
  return validateFn.errors.map((e) => `${e.instancePath || '(svar)'} ${e.message}`);
}

/** Kaster med en læsbar besked, hvis svaret ikke passer til kontrakten. */
export function assertMatchesContract(res, method, pathTemplate) {
  const errors = contractErrors(res, method, pathTemplate);
  if (errors.length > 0) {
    throw new Error(
      `${method.toUpperCase()} ${pathTemplate} → ${res.status} passer ikke til kontrakten:\n  ${errors.join('\n  ')}\nSvar: ${JSON.stringify(res.body)}`,
    );
  }
}

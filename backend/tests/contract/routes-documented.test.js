// C8: alle paths i openapi.yaml findes i API'et (ingen udokumenterede eller manglende endpoints).
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createTestContext } from '../helpers.js';
import { loadOpenApi } from '../../src/app.js';

const ctx = createTestContext();
beforeAll(() => ctx.reset());
afterAll(() => ctx.close());

const doc = loadOpenApi();
const ops = Object.entries(doc.paths).flatMap(([p, def]) =>
  Object.keys(def)
    .filter((m) => ['get', 'post', 'put', 'patch', 'delete'].includes(m))
    .map((m) => [m, p]),
);

describe('openapi.yaml ↔ routes', () => {
  it.each(ops)('%s %s er implementeret', async (method, p) => {
    const url = '/api' + p.replace(/\{[^}]+\}/g, '00000000-0000-4000-8000-000000000000');
    const res = await ctx.api()[method](url).send({});
    expect(res.body?.message).not.toBe("Adressen findes ikke i API'et.");
  });
});

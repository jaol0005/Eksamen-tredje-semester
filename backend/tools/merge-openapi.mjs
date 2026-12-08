// Fletter Spec Kit-kontrakterne (.specify/memory/contracts) til backend/openapi.yaml (T032, T035).
// Takeaway-kontrakten tilføjer kun nye paths; fælles skemaer tages fra core.
// Kør: docker run --rm -v "$PWD":/repo -w /repo/backend node:22-bookworm-slim node tools/merge-openapi.mjs
import fs from 'node:fs';
import YAML from 'yaml';

const read = (p) => YAML.parse(fs.readFileSync(p, 'utf8'));
const core = read('../.specify/memory/contracts/openapi-core.yaml');
const takeaway =
  fs.existsSync('../.specify/memory/contracts/openapi-takeaway.yaml') && process.argv.includes('--with-takeaway')
    ? read('../.specify/memory/contracts/openapi-takeaway.yaml')
    : null;

const merged = structuredClone(core);
merged.info = {
  title: 'Madkastellet Kantineplatform API',
  version: '1.0.0',
  description:
    'Samlet kontrakt for fase 1 (frokost og fælles kerne) og fase 2 (takeaway), flettet fra ' +
    '.specify/memory/contracts. Alle beløb er heltal i øre; tidspunkter er ISO 8601 i UTC; ' +
    'fejl har formatet Error med en dansk message. Alle betalinger er testbetalinger.',
};
merged.servers = [{ url: '/api' }];

if (takeaway) {
  for (const [p, def] of Object.entries(takeaway.paths)) {
    if (merged.paths[p]) throw new Error(`Takeaway-kontrakten må ikke definere ${p} igen`);
    merged.paths[p] = def;
  }
  merged.tags.push(...takeaway.tags.filter((t) => !merged.tags.some((m) => m.name === t.name)));
  for (const [kind, items] of Object.entries(takeaway.components)) {
    merged.components[kind] ??= {};
    for (const [name, def] of Object.entries(items)) {
      if (merged.components[kind][name] && JSON.stringify(merged.components[kind][name]) !== JSON.stringify(def)) {
        // Fælles skemaer er identiske med core ifølge kontrakten; ved forskel vinder core.
        if (!['Error', 'GuestType', 'PaymentMethod'].includes(name)) throw new Error(`Konflikt i components.${kind}.${name}`);
        continue;
      }
      merged.components[kind][name] = def;
    }
  }
}

fs.writeFileSync(
  'openapi.yaml',
  '# Genereret af backend/tools/merge-openapi.mjs – ret kontrakterne i .specify/memory/contracts\n' +
    YAML.stringify(merged, { lineWidth: 0 }),
);
console.log(`openapi.yaml: ${Object.keys(merged.paths).length} paths`);

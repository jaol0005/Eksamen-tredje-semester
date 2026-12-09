#!/usr/bin/env node
// Tjekker, at backend/openapi.yaml stadig indeholder hele fase 1-kontrakten
// (.specify/memory/contracts/openapi-core.yaml). Senere faser må kun tilføje:
// nye paths, operationer, skemaer, felter og enum-værdier er tilladt, men intet fra
// kernen må mangle eller være ændret (C8, plan2.md K6).
//
// Brug: node scripts/check-contract.js [core.yaml] [openapi.yaml]
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const here = dirname(fileURLToPath(import.meta.url));
const backendDir = resolve(here, '..');

// Kernekontrakten ligger i repoet; i Docker-imaget kopieres den ind ved siden af openapi.yaml.
const defaultCore = [
  resolve(backendDir, '../.specify/memory/contracts/openapi-core.yaml'),
  resolve(backendDir, 'contracts/openapi-core.yaml'),
].find((p) => existsSync(p));

const corePath = process.argv[2] ?? defaultCore;
const targetPath = process.argv[3] ?? resolve(backendDir, 'openapi.yaml');

// Tekst, der kun beskriver, og som ikke ændrer kontrakten.
const IGNORED_KEYS = new Set(['description', 'summary', 'example', 'examples']);
// Lister, hvor nye værdier må tilføjes.
const ADDITIVE_LISTS = new Set(['enum', 'tags']);
// De dele af dokumentet, der udgør kontrakten.
const SECTIONS = ['paths', 'components', 'security', 'servers'];

export function compareContracts(core, target) {
  const problems = [];

  const describe = (path) => path.join(' › ') || '(rod)';

  const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

  const sameValue = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  // Parametre og lignende lister matches på navn og placering eller $ref, ikke på index.
  const itemKey = (item) => {
    if (!isObject(item)) return JSON.stringify(item);
    if (item.$ref) return `$ref:${item.$ref}`;
    if (item.name && item.in) return `${item.in}:${item.name}`;
    return null;
  };

  function walk(a, b, path) {
    if (b === undefined) {
      problems.push(`Mangler: ${describe(path)}`);
      return;
    }
    if (Array.isArray(a)) {
      if (!Array.isArray(b)) {
        problems.push(`Ændret type (forventede liste): ${describe(path)}`);
        return;
      }
      const last = path[path.length - 1];
      if (ADDITIVE_LISTS.has(last)) {
        for (const value of a) {
          if (!b.some((x) => sameValue(x, value))) {
            problems.push(`Mangler værdien ${JSON.stringify(value)} i ${describe(path)}`);
          }
        }
        return;
      }
      if (last === 'required') {
        // Et nyt påkrævet felt kan bryde eksisterende klienter, så listen skal være ens.
        const sa = [...a].sort();
        const sb = [...b].sort();
        if (!sameValue(sa, sb)) {
          problems.push(
            `Ændret required i ${describe(path)}: ${JSON.stringify(a)} → ${JSON.stringify(b)}`,
          );
        }
        return;
      }
      const keyed = a.every((item) => itemKey(item) !== null);
      if (keyed) {
        for (const item of a) {
          const key = itemKey(item);
          const match = b.find((x) => itemKey(x) === key);
          walk(item, match, [...path, `[${key}]`]);
        }
        return;
      }
      // Øvrige lister (fx oneOf, allOf): kernens elementer skal stå først og være uændrede.
      a.forEach((item, i) => walk(item, b[i], [...path, `[${i}]`]));
      return;
    }
    if (isObject(a)) {
      if (!isObject(b)) {
        problems.push(`Ændret type (forventede objekt): ${describe(path)}`);
        return;
      }
      for (const [key, value] of Object.entries(a)) {
        if (IGNORED_KEYS.has(key) && path[path.length - 1] !== 'properties') continue;
        walk(value, b[key], [...path, key]);
      }
      return;
    }
    if (!sameValue(a, b)) {
      problems.push(`Ændret: ${describe(path)}: ${JSON.stringify(a)} → ${JSON.stringify(b)}`);
    }
  }

  for (const section of SECTIONS) {
    if (core[section] !== undefined) walk(core[section], target[section], [section]);
  }
  if (core.openapi !== target.openapi) {
    problems.push(`Ændret OpenAPI-version: ${core.openapi} → ${target.openapi}`);
  }
  return problems;
}

function main() {
  if (!corePath || !existsSync(corePath)) {
    console.error('Kan ikke finde openapi-core.yaml. Angiv stien som første argument.');
    process.exit(2);
  }
  const core = parse(readFileSync(corePath, 'utf8'));
  const target = parse(readFileSync(targetPath, 'utf8'));
  const problems = compareContracts(core, target);
  if (problems.length > 0) {
    console.error(`Kontrakttjek fejlede: ${problems.length} afvigelse(r) fra fase 1-kontrakten`);
    for (const p of problems) console.error(`  - ${p}`);
    console.error('Senere faser må kun tilføje til kontrakten (C8). Ret backend/openapi.yaml.');
    process.exit(1);
  }
  console.log('Kontrakttjek bestået: backend/openapi.yaml indeholder hele fase 1-kontrakten.');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}

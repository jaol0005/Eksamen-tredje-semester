// Nulstiller madkastellet_test og kører migrationerne (R12). Kaldes i beforeAll i hver testfil.
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runner } from 'node-pg-migrate';
import pg from 'pg';
import { loadConfig } from '../../src/config.js';
import { createDb } from '../../src/db/index.js';

const migrationsDir = resolve(dirname(fileURLToPath(import.meta.url)), '../../migrations');

export function testConfig(overrides = {}) {
  return loadConfig({ ...process.env, ...overrides });
}

function clientConfig(config) {
  return {
    host: config.DB_HOST,
    port: config.DB_PORT,
    user: config.POSTGRES_USER,
    password: config.POSTGRES_PASSWORD,
    database: config.POSTGRES_DB,
  };
}

/** Tømmer testdatabasen helt og kører alle migrationer. */
export async function resetDatabase(config = testConfig()) {
  if (config.POSTGRES_DB !== 'madkastellet_test') {
    throw new Error(
      `Nægter at nulstille ${config.POSTGRES_DB}; testene må kun bruge madkastellet_test`,
    );
  }
  const client = new pg.Client(clientConfig(config));
  await client.connect();
  try {
    await client.query(`
      DROP SCHEMA IF EXISTS reporting CASCADE;
      DROP SCHEMA public CASCADE;
      CREATE SCHEMA public;
    `);
  } finally {
    await client.end();
  }
  await runner({
    databaseUrl: clientConfig(config),
    dir: migrationsDir,
    direction: 'up',
    migrationsTable: 'pgmigrations',
    log: () => {},
    verbose: false,
  });
}

/** En pool mod testdatabasen. Husk db.close() i afterAll. */
export function createTestDb(config = testConfig()) {
  return createDb(config, { max: 20 });
}

// Nulstiller testdatabasen og kører alle migrationer én gang før testene.
import pg from 'pg';
import { migrate } from '../src/db/migrate.js';

export default async function setup() {
  const url = process.env.TEST_DATABASE_URL ?? 'postgres://madkastellet:madkastellet@localhost:5432/madkastellet_test';
  if (!/_test(\?|$)/.test(new URL(url).pathname + '')) {
    throw new Error('Testene må kun køre mod en database, hvis navn ender på _test');
  }
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  await client.query('DROP SCHEMA IF EXISTS reporting CASCADE');
  await client.query('DROP SCHEMA IF EXISTS public CASCADE');
  await client.query('CREATE SCHEMA public');
  await client.end();
  await migrate(url);
}

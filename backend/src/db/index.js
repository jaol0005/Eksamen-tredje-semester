// Forbindelse til PostgreSQL med timeouts (C10) og en hjælper til databasetransaktioner (C9).
import pg from 'pg';

// Beløb og antal er integer; count() og sum() giver bigint, som vi læser som tal.
pg.types.setTypeParser(20, (v) => Number(v));
// date-kolonner læses som 'YYYY-MM-DD' i stedet for en Date i lokal tid.
pg.types.setTypeParser(1082, (v) => v);

let pool;

export function createPool({ connectionString, statementTimeoutMs, connectTimeoutMs }) {
  return new pg.Pool({
    connectionString,
    max: 20,
    connectionTimeoutMillis: connectTimeoutMs,
    statement_timeout: statementTimeoutMs,
    idle_in_transaction_session_timeout: statementTimeoutMs * 2,
    options: '-c timezone=UTC',
  });
}

export function initDb(cfg) {
  pool = createPool({
    connectionString: cfg.DATABASE_URL,
    statementTimeoutMs: cfg.DB_STATEMENT_TIMEOUT_MS,
    connectTimeoutMs: cfg.DB_CONNECT_TIMEOUT_MS,
  });
  return pool;
}

export function setPool(p) {
  pool = p;
}

export function db() {
  if (!pool) throw new Error('Databasen er ikke initialiseret');
  return pool;
}

export async function query(text, params) {
  return db().query(text, params);
}

/** Kører fn(client) i én transaktion. Kaster fn, rulles hele ændringen tilbage. */
export async function withTransaction(fn) {
  const client = await db().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function closeDb() {
  if (pool) await pool.end();
  pool = undefined;
}

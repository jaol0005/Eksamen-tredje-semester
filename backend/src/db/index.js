import pg from 'pg';
import { config } from '../config.js';

const { Pool } = pg;

// PostgreSQL DATE is a calendar date, not an instant. Keep its ISO text form
// so JSON/API comparisons are not shifted by JavaScript's UTC Date conversion.
pg.types.setTypeParser(1082, (value) => value);

export const pool = new Pool({
  connectionString: config.DATABASE_URL,
  statement_timeout: config.DB_STATEMENT_TIMEOUT_MS,
  connectionTimeoutMillis: config.DB_CONNECT_TIMEOUT_MS,
  application_name: 'madkastellet-api',
  max: 10,
});

export async function withTransaction(work, client = pool) {
  const connection = client === pool ? await pool.connect() : client;
  const release = client === pool;
  try {
    await connection.query('BEGIN');
    const result = await work(connection);
    await connection.query('COMMIT');
    return result;
  } catch (error) {
    await connection.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    if (release) connection.release();
  }
}

export async function pingDatabase() {
  await pool.query('SELECT 1');
  return true;
}

export async function closeDatabase() {
  await pool.end();
}

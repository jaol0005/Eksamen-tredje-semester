// PostgreSQL-pool med timeouts (R5, C9, C10). Timeouts og låsefejl bliver til
// DatabaseUnavailableError, som API'et svarer med 503 SERVICE_UNAVAILABLE.
import pg from 'pg';
import { DatabaseUnavailableError } from '../http/errors.js';

// SQLSTATE: 57014 = statement_timeout/annulleret, 55P03 = lock_timeout.
const UNAVAILABLE_CODES = new Set(['57014', '55P03']);

function isUnavailable(err) {
  if (!err) return false;
  if (UNAVAILABLE_CODES.has(err.code)) return true;
  if (['ECONNREFUSED', 'ETIMEDOUT', 'ENOTFOUND', 'EAI_AGAIN'].includes(err.code)) return true;
  const msg = String(err.message ?? '');
  return (
    msg.includes('timeout exceeded when trying to connect') ||
    msg.includes('Connection terminated due to connection timeout') ||
    msg.includes('Connection terminated unexpectedly')
  );
}

/** Oversætter databasefejl, der skyldes timeouts eller utilgængelighed. */
export function mapDbError(err) {
  if (err instanceof DatabaseUnavailableError) return err;
  if (isUnavailable(err)) return new DatabaseUnavailableError(undefined, { cause: err });
  return err;
}

/**
 * @param {ReturnType<typeof import('../config.js').loadConfig>} config
 * @param {{ database?: string, max?: number }} [options]
 */
export function createDb(config, options = {}) {
  const pool = new pg.Pool({
    host: config.DB_HOST,
    port: config.DB_PORT,
    user: config.POSTGRES_USER,
    password: config.POSTGRES_PASSWORD,
    database: options.database ?? config.POSTGRES_DB,
    max: options.max ?? 10,
    connectionTimeoutMillis: config.DB_CONNECT_TIMEOUT_MS,
    // Sættes pr. forbindelse af pg (SET ved opstart af forbindelsen).
    statement_timeout: config.DB_STATEMENT_TIMEOUT_MS,
    lock_timeout: config.DB_LOCK_TIMEOUT_MS ?? 2000,
    application_name: 'madkastellet-api',
  });
  // En fejl på en ledig forbindelse må ikke vælte processen.
  pool.on('error', () => {});

  async function query(text, params) {
    try {
      return await pool.query(text, params);
    } catch (err) {
      throw mapDbError(err);
    }
  }

  async function connect() {
    try {
      return await pool.connect();
    } catch (err) {
      throw mapDbError(err);
    }
  }

  /**
   * Kører fn(tx) i én transaktion. tx.query har samme form som pool.query.
   * Ved fejl rulles alt tilbage, og fejlen kastes videre (oversat ved timeouts).
   * @template T
   * @param {(tx: { query: (text: string, params?: unknown[]) => Promise<pg.QueryResult> }) => Promise<T>} fn
   * @returns {Promise<T>}
   */
  async function withTransaction(fn) {
    const client = await connect();
    const tx = {
      query: async (text, params) => {
        try {
          return await client.query(text, params);
        } catch (err) {
          throw mapDbError(err);
        }
      },
    };
    try {
      await tx.query('BEGIN');
      const result = await fn(tx);
      await tx.query('COMMIT');
      return result;
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Forbindelsen kan være død; den fjernes nedenfor.
      }
      throw mapDbError(err);
    } finally {
      client.release();
    }
  }

  return { pool, query, connect, withTransaction, close: () => pool.end() };
}

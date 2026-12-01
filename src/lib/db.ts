import { Pool } from 'pg';
import { createClient } from '@libsql/client';
import path from 'path';

// Detection: PostgreSQL vs SQLite fallback
const rawDbUrl = process.env.DATABASE_URL?.trim();
const hasPlaceholderPassword = Boolean(
  rawDbUrl &&
  (rawDbUrl.includes('[YOUR-PASSWORD]') ||
   rawDbUrl.includes('[PASSWORD]') ||
   rawDbUrl.includes('YOUR-PASSWORD'))
);

const isPostgres = Boolean(
  rawDbUrl &&
  rawDbUrl.startsWith('postgres') &&
  !hasPlaceholderPassword
);

let pgPool: Pool | null = null;
let sqliteClient: any = null;

function getSqliteClient() {
  if (!sqliteClient) {
    const dbPath = path.resolve(process.cwd(), 'ananya.db');
    sqliteClient = createClient({
      url: `file:${dbPath}`
    });
  }
  return sqliteClient;
}

if (isPostgres && rawDbUrl) {
  try {
    pgPool = new Pool({
      connectionString: rawDbUrl,
      ssl: rawDbUrl.includes('localhost') ? false : { rejectUnauthorized: false },
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    });
    console.log('[Database] Configured PostgreSQL pool for Supabase/Cloud.');
  } catch (e) {
    console.warn('[Database] Failed to initialize PostgreSQL pool, falling back to SQLite.', e);
  }
} else {
  if (hasPlaceholderPassword) {
    console.warn('[Database] DATABASE_URL contains placeholder [YOUR-PASSWORD]. Operating safely with SQLite fallback.');
  }
  getSqliteClient();
}

export function getDatabaseType(): 'postgres' | 'sqlite' {
  return isPostgres && pgPool ? 'postgres' : 'sqlite';
}

export function getPgPool(): Pool | null {
  return isPostgres ? pgPool : null;
}

// Convert PostgreSQL $1, $2, ... to SQLite ?
function convertPgParamsToSqlite(sql: string): string {
  return sql.replace(/\$\d+/g, '?');
}

export interface DbResult<T = any> {
  rows: T[];
  rowCount?: number;
}

export interface TransactionClient {
  query<T = any>(sql: string, params?: any[]): Promise<DbResult<T>>;
}

export async function query<T = any>(text: string, params: any[] = []): Promise<DbResult<T>> {
  if (isPostgres && pgPool) {
    try {
      const result = await pgPool.query(text, params);
      return {
        rows: result.rows,
        rowCount: result.rowCount ?? result.rows.length
      };
    } catch (err: any) {
      console.error('[Database] PostgreSQL query error:', err.message || err);
      // Fallback gracefully to SQLite if credentials failed or connection dropped
      if (err.code === '28P01' || err.message?.includes('authentication') || err.message?.includes('connect')) {
        console.warn('[Database] PostgreSQL unreachable/unauthorized, falling back to SQLite query execution.');
        const sqliteSql = convertPgParamsToSqlite(text);
        const result = await getSqliteClient().execute({
          sql: sqliteSql,
          args: params
        });
        return {
          rows: (result.rows || []) as unknown as T[],
          rowCount: result.rowsAffected ?? result.rows?.length ?? 0
        };
      }
      throw err;
    }
  } else {
    const sqliteSql = convertPgParamsToSqlite(text);
    const result = await getSqliteClient().execute({
      sql: sqliteSql,
      args: params
    });
    return {
      rows: (result.rows || []) as unknown as T[],
      rowCount: result.rowsAffected ?? result.rows?.length ?? 0
    };
  }
}

export async function transaction<T>(callback: (client: TransactionClient) => Promise<T>): Promise<T> {
  if (isPostgres && pgPool) {
    try {
      const client = await pgPool.connect();
      try {
        await client.query('BEGIN');
        const txClient: TransactionClient = {
          query: async (sql: string, params?: any[]) => {
            const res = await client.query(sql, params);
            return { rows: res.rows, rowCount: res.rowCount ?? res.rows.length };
          }
        };
        const result = await callback(txClient);
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    } catch (poolErr: any) {
      console.warn('[Database] PostgreSQL transaction failed to connect, falling back to SQLite transaction:', poolErr.message);
      return runSqliteTransaction(callback);
    }
  } else {
    return runSqliteTransaction(callback);
  }
}

async function runSqliteTransaction<T>(callback: (client: TransactionClient) => Promise<T>): Promise<T> {
  const tx = await getSqliteClient().transaction('write');
  try {
    const txClient: TransactionClient = {
      query: async (sql: string, params: any[] = []) => {
        const sqliteSql = convertPgParamsToSqlite(sql);
        const res = await tx.execute({ sql: sqliteSql, args: params });
        return {
          rows: (res.rows || []) as any,
          rowCount: res.rowsAffected ?? res.rows?.length ?? 0
        };
      }
    };
    const result = await callback(txClient);
    await tx.commit();
    return result;
  } catch (err) {
    await tx.rollback();
    throw err;
  }
}

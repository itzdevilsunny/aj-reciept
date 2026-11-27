import { Pool } from 'pg';
import { createClient } from '@libsql/client';
import path from 'path';

// Detection: PostgreSQL vs SQLite fallback
const isPostgres = Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.startsWith('postgres'));

let pgPool: Pool | null = null;
let sqliteClient: any = null;

export function getDatabaseType(): 'postgres' | 'sqlite' {
  return isPostgres ? 'postgres' : 'sqlite';
}

if (isPostgres) {
  pgPool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_URL?.includes('localhost') ? false : { rejectUnauthorized: false }
  });
} else {
  // Use local SQLite file
  const dbPath = path.resolve(process.cwd(), 'ananya.db');
  sqliteClient = createClient({
    url: `file:${dbPath}`
  });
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
    const result = await pgPool.query(text, params);
    return {
      rows: result.rows,
      rowCount: result.rowCount ?? result.rows.length
    };
  } else {
    const sqliteSql = convertPgParamsToSqlite(text);
    const result = await sqliteClient.execute({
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
  } else {
    // LibSQL / SQLite transaction
    const tx = await sqliteClient.transaction('write');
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
}

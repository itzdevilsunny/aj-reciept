import { drizzle } from 'drizzle-orm/node-postgres';
import { getPgPool } from '@/lib/db';
import * as schema from './schema';

export function getDb() {
  const pool = getPgPool();
  if (!pool) {
    throw new Error('PostgreSQL pool is not configured. Check DATABASE_URL.');
  }
  return drizzle(pool, { schema });
}

export * from './schema';

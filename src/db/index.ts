import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { resolveDbConfig } from '../domain/deployment.ts';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

const resolvedDb = resolveDbConfig(process.env);

export const isDatabaseConfigured = (): boolean => resolvedDb.configured;
export const getDatabaseSource = () => resolvedDb.source;

export const createPool = () => {
  if (!global._postgresPool) {
    if (!resolvedDb.configured || !resolvedDb.poolConfig) {
      return null;
    }

    global._postgresPool = new Pool(resolvedDb.poolConfig);
    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();

export const db = pool
  ? drizzle(pool, { schema })
  : (new Proxy(
      {},
      {
        get() {
          throw new Error(
            'DATABASE_NOT_CONFIGURED: Set SQL_HOST/SQL_DB_NAME/SQL_USER/SQL_PASSWORD or DATABASE_URL in environment variables.'
          );
        },
      }
    ) as ReturnType<typeof drizzle<typeof schema>>);

export { pool };

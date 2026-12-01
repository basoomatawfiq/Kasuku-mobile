import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config();

const sqlHost = process.env.SQL_HOST?.trim();
const sqlDbName = process.env.SQL_DB_NAME?.trim();
const user = (process.env.SQL_ADMIN_USER ?? process.env.SQL_USER)?.trim();
const password = process.env.SQL_ADMIN_PASSWORD ?? process.env.SQL_PASSWORD;
const databaseUrl = process.env.DATABASE_URL?.trim();

const useCloudSqlEnv = Boolean(sqlHost && sqlDbName && user && password !== undefined);

if (!useCloudSqlEnv && !databaseUrl) {
  throw new Error(
    'Set SQL_HOST/SQL_DB_NAME/SQL_ADMIN_USER/SQL_ADMIN_PASSWORD or DATABASE_URL before running Drizzle migrations.'
  );
}

const sslEnabled = (process.env.SQL_SSL ?? '').trim().toLowerCase();

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials: useCloudSqlEnv
    ? {
        host: sqlHost!,
        port: process.env.SQL_PORT ? Number(process.env.SQL_PORT) : 5432,
        user: user!,
        password: password!,
        database: sqlDbName!,
        ssl: sslEnabled === 'true' ? { rejectUnauthorized: false } : false,
      }
    : {
        url: databaseUrl!,
      },
  verbose: true,
});

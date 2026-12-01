import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isOriginAllowed,
  parseAllowedOrigins,
  resolveDbConfig,
  shouldAutoSeed,
} from '../domain/deployment';
import { buildApiUrl, resolveApiBaseUrl } from '../lib/api';

test('shouldAutoSeed blocks automatic sample seeding in production unless explicitly enabled', () => {
  assert.equal(shouldAutoSeed({ NODE_ENV: 'production' }), false);
  assert.equal(shouldAutoSeed({ NODE_ENV: 'production', ALLOW_DEV_SEED: 'false' }), false);
  assert.equal(shouldAutoSeed({ NODE_ENV: 'production', ALLOW_DEV_SEED: 'true' }), true);
  assert.equal(shouldAutoSeed({ NODE_ENV: 'development' }), true);
});

test('CORS allowlist rejects wildcard and unknown origins in production while allowing configured Vercel domains', () => {
  const env = {
    NODE_ENV: 'production',
    CORS_ALLOWED_ORIGINS: 'https://kasuku-mobile.vercel.app, *, MY_APP_URL',
    VERCEL_PROJECT_PRODUCTION_URL: 'kasuku.live',
  };

  const allowed = parseAllowedOrigins(env);
  assert.deepEqual(allowed, ['https://kasuku-mobile.vercel.app', 'https://kasuku.live']);
  assert.equal(allowed.includes('*'), false);

  assert.equal(isOriginAllowed('https://kasuku-mobile.vercel.app', env), true);
  assert.equal(isOriginAllowed('https://kasuku.live', env), true);
  assert.equal(isOriginAllowed('https://evil-site.example', env), false);
  assert.equal(isOriginAllowed('http://localhost:3000', env), false);
  // Same-origin request matching Host header
  assert.equal(isOriginAllowed('https://preview-123.vercel.app', env, 'preview-123.vercel.app'), true);
});

test('resolveDbConfig supports Cloud SQL env vars and DATABASE_URL fallback without localhost in production', () => {
  const cloudSql = resolveDbConfig({
    SQL_HOST: '10.0.0.5',
    SQL_DB_NAME: 'kasuku',
    SQL_USER: 'app_user',
    SQL_PASSWORD: 'secret',
  });
  assert.equal(cloudSql.configured, true);
  assert.equal(cloudSql.source, 'cloudsql_env');
  assert.equal(cloudSql.poolConfig?.host, '10.0.0.5');

  const databaseUrl = resolveDbConfig({
    DATABASE_URL: 'postgresql://user:pass@db.example.com:5432/kasuku?sslmode=require',
  });
  assert.equal(databaseUrl.configured, true);
  assert.equal(databaseUrl.source, 'database_url');
  assert.ok(databaseUrl.poolConfig?.connectionString?.includes('db.example.com'));

  const missing = resolveDbConfig({ NODE_ENV: 'production' });
  assert.equal(missing.configured, false);
  assert.equal(missing.source, 'unconfigured');
  assert.equal(missing.poolConfig, null);
});

test('resolveApiBaseUrl rejects localhost in production and builds clean endpoint URLs', () => {
  assert.equal(resolveApiBaseUrl('http://localhost:3000', true), '');
  assert.equal(resolveApiBaseUrl('https://api.kasuku.live/', true), 'https://api.kasuku.live');
  assert.equal(resolveApiBaseUrl('http://localhost:3000', false), 'http://localhost:3000');
  assert.equal(buildApiUrl('/api/catalog', 'https://api.kasuku.live'), 'https://api.kasuku.live/api/catalog');
  assert.equal(buildApiUrl('/api/catalog', ''), '/api/catalog');
});

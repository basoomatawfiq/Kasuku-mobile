import type { PoolConfig } from 'pg';

export interface EnvLike {
  [key: string]: string | undefined;
}

export interface ResolvedDbConfig {
  configured: boolean;
  source: 'cloudsql_env' | 'database_url' | 'unconfigured';
  poolConfig: PoolConfig | null;
}

const PLACEHOLDER_VALUES = new Set(['MY_APP_URL', 'YOUR_APP_URL', '']);

function normalizeOriginCandidate(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '*' || PLACEHOLDER_VALUES.has(trimmed)) {
    return null;
  }
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function shouldAutoSeed(env: EnvLike = process.env): boolean {
  if (env.ALLOW_DEV_SEED === 'true') {
    return true;
  }
  return env.NODE_ENV !== 'production';
}

export function parseAllowedOrigins(env: EnvLike = process.env): string[] {
  const origins = new Set<string>();

  const explicitList = (env.CORS_ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);

  const candidates = [
    ...explicitList,
    env.APP_URL,
    env.FRONTEND_URL,
    env.VITE_APP_URL,
    env.VERCEL_URL,
    env.VERCEL_PROJECT_PRODUCTION_URL,
    env.VERCEL_BRANCH_URL,
  ];

  for (const candidate of candidates) {
    if (!candidate) continue;
    const origin = normalizeOriginCandidate(candidate);
    if (origin) origins.add(origin);
  }

  if (env.NODE_ENV !== 'production') {
    origins.add('http://localhost:3000');
    origins.add('http://127.0.0.1:3000');
    origins.add('http://localhost:5173');
    origins.add('http://127.0.0.1:5173');
  }

  return Array.from(origins);
}

export function isOriginAllowed(
  origin: string | undefined,
  env: EnvLike = process.env,
  requestHost?: string
): boolean {
  // Non-CORS / same-origin navigation / server-to-server health probes omit Origin
  if (!origin) {
    return true;
  }

  let normalizedOrigin: string;
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    normalizedOrigin = parsed.origin;
  } catch {
    return false;
  }

  if (requestHost) {
    const cleanHost = requestHost.trim().toLowerCase();
    if (normalizedOrigin.toLowerCase() === `https://${cleanHost}`) {
      return true;
    }
    if (env.NODE_ENV !== 'production' && normalizedOrigin.toLowerCase() === `http://${cleanHost}`) {
      return true;
    }
  }

  return parseAllowedOrigins(env).includes(normalizedOrigin);
}

function resolveSslOption(env: EnvLike): boolean | { rejectUnauthorized: boolean } | undefined {
  const raw = (env.SQL_SSL ?? '').trim().toLowerCase();
  if (!raw || raw === 'false' || raw === 'disable') {
    return undefined;
  }
  if (raw === 'no-verify') {
    return { rejectUnauthorized: false };
  }
  if (raw === 'true' || raw === 'require') {
    return env.SQL_SSL_REJECT_UNAUTHORIZED === 'false'
      ? { rejectUnauthorized: false }
      : { rejectUnauthorized: true };
  }
  return undefined;
}

export function resolveDbConfig(env: EnvLike = process.env): ResolvedDbConfig {
  const ssl = resolveSslOption(env);
  const host = env.SQL_HOST?.trim();
  const database = env.SQL_DB_NAME?.trim();
  const user = (env.SQL_USER ?? env.SQL_ADMIN_USER)?.trim();
  const password = env.SQL_PASSWORD ?? env.SQL_ADMIN_PASSWORD;

  if (host && database && user && password !== undefined) {
    const port = env.SQL_PORT ? Number(env.SQL_PORT) : 5432;
    return {
      configured: true,
      source: 'cloudsql_env',
      poolConfig: {
        host,
        port: Number.isFinite(port) && port > 0 ? port : 5432,
        user,
        password,
        database,
        ...(ssl !== undefined ? { ssl } : {}),
        max: env.VERCEL ? 5 : 10,
        connectionTimeoutMillis: 10_000,
        idleTimeoutMillis: 30_000,
      },
    };
  }

  const databaseUrl = env.DATABASE_URL?.trim();
  if (databaseUrl && /^postgres(ql)?:\/\//i.test(databaseUrl)) {
    const urlForcesSsl = /sslmode=(require|verify-ca|verify-full)/i.test(databaseUrl);
    return {
      configured: true,
      source: 'database_url',
      poolConfig: {
        connectionString: databaseUrl,
        ...(ssl !== undefined
          ? { ssl }
          : urlForcesSsl
          ? { ssl: { rejectUnauthorized: env.SQL_SSL_REJECT_UNAUTHORIZED !== 'false' } }
          : {}),
        max: env.VERCEL ? 5 : 10,
        connectionTimeoutMillis: 10_000,
        idleTimeoutMillis: 30_000,
      },
    };
  }

  return {
    configured: false,
    source: 'unconfigured',
    poolConfig: null,
  };
}

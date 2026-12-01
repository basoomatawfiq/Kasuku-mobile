const LOCALHOST_HOSTS = new Set(['localhost', '127.0.0.1', '0.0.0.0', '::1']);

export function resolveApiBaseUrl(rawBase?: string, isProd = false): string {
  const trimmed = (rawBase ?? '').trim();
  if (!trimmed) {
    return '';
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    if (isProd && LOCALHOST_HOSTS.has(parsed.hostname.toLowerCase())) {
      return '';
    }
    return trimmed.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export function buildApiUrl(path: string, baseUrl: string): string {
  if (/^https?:\/\//i.test(path)) {
    return path;
  }
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return baseUrl ? `${baseUrl}${normalizedPath}` : normalizedPath;
}

const API_BASE_URL = resolveApiBaseUrl(
  import.meta.env?.VITE_API_BASE_URL,
  Boolean(import.meta.env?.PROD)
);

export function apiUrl(path: string): string {
  return buildApiUrl(path, API_BASE_URL);
}

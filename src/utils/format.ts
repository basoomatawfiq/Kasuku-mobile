import type { CurrencyCode } from '../types/kasuku';

export function formatDuration(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${Math.max(1, mins)}m`;
}

export function formatCurrency(amountUgx: number, displayCurrency: CurrencyCode = 'UGX'): string {
  if (amountUgx === 0) return 'Free';
  if (displayCurrency === 'KES') {
    const kes = Math.round(amountUgx * 0.035);
    return `KES ${kes.toLocaleString('en-US')}`;
  }
  if (displayCurrency === 'USD') {
    const usd = (amountUgx * 0.00027).toFixed(2);
    return `$${usd}`;
  }
  return `UGX ${amountUgx.toLocaleString('en-US')}`;
}

export function formatCompactNumber(num: number): string {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return String(num);
}

export function sanitizeExternalUrl(url: string): string {
  try {
    if (url.startsWith('/') || url.startsWith('#')) return url;
    const parsed = new URL(url);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return '#';
  } catch {
    return '#';
  }
}

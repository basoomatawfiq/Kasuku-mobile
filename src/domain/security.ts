import crypto from 'node:crypto';

export type AdminRole =
  | 'SUPER_ADMIN'
  | 'ADMIN'
  | 'CONTENT_MANAGER'
  | 'FINANCE_MANAGER'
  | 'SUPPORT'
  | 'USER';

export type AdminPermission =
  | 'VIEW_OVERVIEW'
  | 'MANAGE_USERS'
  | 'MANAGE_ROLES'
  | 'MANAGE_PRIMARY_YOUTUBE'
  | 'MANAGE_PARTNER_CHANNELS'
  | 'MANAGE_CATALOG'
  | 'MANAGE_LIVE_EVENTS'
  | 'MANAGE_SUBSCRIPTIONS'
  | 'VIEW_PAYMENTS'
  | 'MANAGE_PAYMENTS'
  | 'MANAGE_ADS'
  | 'MANAGE_LICENSING'
  | 'VIEW_ANALYTICS'
  | 'VIEW_AUDIT_LOGS'
  | 'MANAGE_SETTINGS';

const ROLE_PERMISSIONS: Record<AdminRole, AdminPermission[]> = {
  SUPER_ADMIN: [
    'VIEW_OVERVIEW',
    'MANAGE_USERS',
    'MANAGE_ROLES',
    'MANAGE_PRIMARY_YOUTUBE',
    'MANAGE_PARTNER_CHANNELS',
    'MANAGE_CATALOG',
    'MANAGE_LIVE_EVENTS',
    'MANAGE_SUBSCRIPTIONS',
    'VIEW_PAYMENTS',
    'MANAGE_PAYMENTS',
    'MANAGE_ADS',
    'MANAGE_LICENSING',
    'VIEW_ANALYTICS',
    'VIEW_AUDIT_LOGS',
    'MANAGE_SETTINGS',
  ],
  ADMIN: [
    'VIEW_OVERVIEW',
    'MANAGE_USERS',
    'MANAGE_PRIMARY_YOUTUBE',
    'MANAGE_PARTNER_CHANNELS',
    'MANAGE_CATALOG',
    'MANAGE_LIVE_EVENTS',
    'MANAGE_SUBSCRIPTIONS',
    'VIEW_PAYMENTS',
    'MANAGE_ADS',
    'MANAGE_LICENSING',
    'VIEW_ANALYTICS',
    'VIEW_AUDIT_LOGS',
  ],
  CONTENT_MANAGER: [
    'VIEW_OVERVIEW',
    'MANAGE_PRIMARY_YOUTUBE',
    'MANAGE_PARTNER_CHANNELS',
    'MANAGE_CATALOG',
    'MANAGE_LIVE_EVENTS',
    'MANAGE_ADS',
    'MANAGE_LICENSING',
  ],
  FINANCE_MANAGER: [
    'VIEW_OVERVIEW',
    'MANAGE_SUBSCRIPTIONS',
    'VIEW_PAYMENTS',
    'MANAGE_PAYMENTS',
    'VIEW_ANALYTICS',
    'VIEW_AUDIT_LOGS',
  ],
  SUPPORT: ['VIEW_OVERVIEW', 'MANAGE_USERS', 'VIEW_PAYMENTS', 'VIEW_AUDIT_LOGS'],
  USER: [],
};

export function hasPermission(role: AdminRole, permission: AdminPermission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function isStaffRole(role: AdminRole): boolean {
  return role !== 'USER';
}

export function signPlaybackToken(
  payload: {
    userId: string;
    mediaType: 'MOVIE' | 'EPISODE' | 'LIVE_EVENT';
    mediaId: string;
    quality: string;
    exp: number;
  },
  secret: string
): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyPlaybackToken(
  token: string,
  secret: string,
  nowMs = Date.now()
): {
  valid: boolean;
  payload?: {
    userId: string;
    mediaType: 'MOVIE' | 'EPISODE' | 'LIVE_EVENT';
    mediaId: string;
    quality: string;
    exp: number;
  };
  reason?: string;
} {
  const parts = token.split('.');
  if (parts.length !== 2) return { valid: false, reason: 'MALFORMED_TOKEN' };
  const [encoded, providedSig] = parts;
  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reason: 'INVALID_SIGNATURE' };
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (typeof parsed.exp !== 'number' || nowMs > parsed.exp) {
      return { valid: false, reason: 'TOKEN_EXPIRED' };
    }
    return { valid: true, payload: parsed };
  } catch {
    return { valid: false, reason: 'INVALID_PAYLOAD' };
  }
}

export function signWebhookPayload(rawPayload: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(rawPayload).digest('hex');
}

export function verifyWebhookSignature(
  rawPayload: string,
  providedSignature: string,
  secret: string
): boolean {
  if (!providedSignature || !secret) return false;
  const expected = signWebhookPayload(rawPayload, secret);
  const a = Buffer.from(providedSignature, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

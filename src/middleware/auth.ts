import type { NextFunction, Request, Response } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { profiles, users } from '../db/schema.ts';
import { hasPermission, type AdminPermission, type AdminRole } from '../domain/security.ts';

const OWNER_EMAIL = 'basoomatawfiq1427@gmail.com';

export interface DbUserRecord {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  role: AdminRole;
  status: 'ACTIVE' | 'SUSPENDED' | 'DELETED';
  preferredCurrency: string;
}

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  dbUser?: DbUserRecord;
}

export async function getOrCreateDbUser(decoded: DecodedIdToken): Promise<DbUserRecord> {
  try {
    const email = (decoded.email ?? `${decoded.uid}@kasuku.local`).toLowerCase();
    const displayName = decoded.name || email.split('@')[0] || 'KASUKU Viewer';
    const isOwner = email === OWNER_EMAIL.toLowerCase();

    const existing = await db.select().from(users).where(eq(users.uid, decoded.uid));
    if (existing.length > 0) {
      const row = existing[0];
      if (isOwner && row.role !== 'SUPER_ADMIN') {
        const updated = await db
          .update(users)
          .set({ role: 'SUPER_ADMIN', updatedAt: new Date() })
          .where(eq(users.id, row.id))
          .returning();
        return updated[0] as DbUserRecord;
      }
      return row as DbUserRecord;
    }

    const inserted = await db
      .insert(users)
      .values({
        uid: decoded.uid,
        email,
        displayName,
        avatarUrl: decoded.picture ?? null,
        role: isOwner ? 'SUPER_ADMIN' : 'USER',
        status: 'ACTIVE',
        preferredCurrency: 'UGX',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName,
          avatarUrl: decoded.picture ?? null,
          updatedAt: new Date(),
        },
      })
      .returning();

    const userRecord = inserted[0] as DbUserRecord;

    const existingProfiles = await db
      .select()
      .from(profiles)
      .where(eq(profiles.userId, userRecord.id));
    if (existingProfiles.length === 0) {
      await db.insert(profiles).values({
        userId: userRecord.id,
        name: displayName.split(' ')[0] || 'Primary',
        avatarColor: '#D99B26',
        isKids: false,
        language: 'en',
      });
    }

    return userRecord;
  } catch (error) {
    console.error('Database user synchronization failed:', error);
    throw new Error('Failed to synchronize user account.', { cause: error });
  }
}

export async function optionalAuth(req: AuthRequest, _res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }
  const token = authHeader.split('Bearer ')[1]?.trim();
  if (!token) return next();

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decoded;
    req.dbUser = await getOrCreateDbUser(decoded);
  } catch {
    // Guests remain unauthenticated when optional token is invalid
  }
  return next();
}

export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  const token = authHeader.split('Bearer ')[1]?.trim();
  if (!token) {
    return res.status(401).json({ error: 'Authentication token missing.' });
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const dbUser = await getOrCreateDbUser(decoded);
    if (dbUser.status === 'SUSPENDED') {
      return res.status(403).json({ error: 'This account has been suspended by administration.' });
    }
    if (dbUser.status === 'DELETED') {
      return res.status(403).json({ error: 'This account has been deleted.' });
    }
    req.firebaseUser = decoded;
    req.dbUser = dbUser;
    return next();
  } catch (error) {
    console.error('Auth verification error:', error);
    return res.status(401).json({ error: 'Invalid or expired authentication session.' });
  }
}

export function requirePermission(permission: AdminPermission) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.dbUser) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!hasPermission(req.dbUser.role, permission)) {
      return res.status(403).json({
        error: `Insufficient administrative privileges (${req.dbUser.role} lacks ${permission}).`,
      });
    }
    return next();
  };
}

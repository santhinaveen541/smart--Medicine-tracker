import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq, sql } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';

import { verifySessionToken } from '../utils/authCrypto.ts';

export interface DbUser {
  id: number;
  uid: string;
  username: string | null;
  email: string;
  fullName: string;
  role: string;
  department: string;
  phone: string | null;
  avatarUrl: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export const publicUserColumns = {
  id: users.id,
  uid: users.uid,
  username: users.username,
  email: users.email,
  fullName: users.fullName,
  role: users.role,
  department: users.department,
  phone: users.phone,
  avatarUrl: users.avatarUrl,
  isActive: users.isActive,
  createdAt: users.createdAt,
  updatedAt: users.updatedAt,
};

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  dbUser?: DbUser;
}

const INITIAL_ADMIN_EMAIL = (process.env['ADMIN_EMAIL'] || '').trim().toLowerCase();

export async function syncFirebaseUser(decoded: DecodedIdToken): Promise<DbUser> {
  const email = (decoded.email ?? '').trim().toLowerCase();
  const fullName = decoded.name?.trim() || email.split('@')[0] || 'Healthcare User';
  const avatarUrl = decoded.picture ?? '';

  try {
    const existing = await db
      .select(publicUserColumns)
      .from(users)
      .where(eq(users.uid, decoded.uid))
      .limit(1);

    if (existing[0]) {
      const updated = await db
        .update(users)
        .set({
          email: email || existing[0].email,
          avatarUrl: avatarUrl || existing[0].avatarUrl,
          updatedAt: new Date(),
        })
        .where(eq(users.id, existing[0].id))
        .returning(publicUserColumns);
      return updated[0] as DbUser;
    }

    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(users);

    const isBootstrapAdmin =
      count === 0 || (INITIAL_ADMIN_EMAIL.length > 0 && email === INITIAL_ADMIN_EMAIL);

    const inserted = await db
      .insert(users)
      .values({
        uid: decoded.uid,
        email: email || `${decoded.uid}@meditrack.local`,
        fullName,
        role: isBootstrapAdmin ? 'admin' : 'pharmacist',
        department: isBootstrapAdmin ? 'Pharmacy Administration' : 'Main Pharmacy',
        avatarUrl,
        isActive: true,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: email || `${decoded.uid}@meditrack.local`,
          updatedAt: new Date(),
        },
      })
      .returning(publicUserColumns);

    return inserted[0] as DbUser;
  } catch (error) {
    console.error('Database user sync failed:', error);
    throw new Error('Unable to verify account profile right now.', { cause: error });
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication token is empty.' });
    return;
  }

  // First check HMAC-signed session token issued by manual registration/login
  const sessionPayload = verifySessionToken(token);
  if (sessionPayload) {
    try {
      const [dbUser] = await db
        .select(publicUserColumns)
        .from(users)
        .where(eq(users.id, sessionPayload.sub))
        .limit(1);
      if (!dbUser || dbUser.uid !== sessionPayload.uid) {
        res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
        return;
      }
      if (!dbUser.isActive) {
        res.status(403).json({ error: 'This account has been deactivated by an administrator.' });
        return;
      }
      req.dbUser = dbUser as DbUser;
      next();
      return;
    } catch (error) {
      console.error('Session user lookup error:', error);
      res.status(500).json({ error: 'Unable to verify session right now.' });
      return;
    }
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decoded;
    const dbUser = await syncFirebaseUser(decoded);
    if (!dbUser.isActive) {
      res.status(403).json({ error: 'This account has been deactivated by an administrator.' });
      return;
    }
    req.dbUser = dbUser;
    next();
  } catch (error) {
    console.error('Auth verification error:', error);
    res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
  }
};

export const requireRole = (allowedRoles: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    const role = req.dbUser?.role ?? '';
    if (!allowedRoles.includes(role)) {
      res.status(403).json({ error: 'You do not have permission to perform this action.' });
      return;
    }
    next();
  };
};

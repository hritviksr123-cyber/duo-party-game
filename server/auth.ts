import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { db, safeJsonParse } from './db.js';

export interface AuthUser {
  id: string;
  email: string | null;
  username: string;
  roles: string[];
  status: string;
  avatar_config: Record<string, string>;
  preferences: Record<string, unknown>;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthUser | null;
    }
  }
}

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    // Ephemeral process fallback only if unset; recommend setting JWT_SECRET in .env
    if (!globalThis.__hexedEphemeralJwtSecret) {
      globalThis.__hexedEphemeralJwtSecret = Math.random().toString(36).slice(2) + Date.now().toString(36);
    }
    return globalThis.__hexedEphemeralJwtSecret;
  }
  return secret;
}

declare global {
  var __hexedEphemeralJwtSecret: string | undefined;
}

export function signAuthToken(userId: string): string {
  return jwt.sign({ sub: userId }, getJwtSecret(), { expiresIn: '7d' });
}

export function extractToken(req: Request): string | null {
  const cookieToken = req.cookies?.hexed_token;
  if (typeof cookieToken === 'string' && cookieToken.length > 0) return cookieToken;
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return null;
}

export function loadUserById(userId: string): AuthUser | null {
  const row = db
    .prepare('SELECT id, email, username, status, avatar_config, preferences FROM profiles WHERE id = ?')
    .get(userId) as
    | {
        id: string;
        email: string | null;
        username: string;
        status: string;
        avatar_config: string;
        preferences: string;
      }
    | undefined;

  if (!row) return null;
  const roleRows = db.prepare('SELECT role FROM user_roles WHERE user_id = ?').all(userId) as { role: string }[];
  return {
    id: row.id,
    email: row.email,
    username: row.username,
    roles: roleRows.map((r) => r.role),
    status: row.status,
    avatar_config: safeJsonParse(row.avatar_config, {}),
    preferences: safeJsonParse(row.preferences, {}),
  };
}

export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = extractToken(req);
  if (!token) {
    req.authUser = null;
    next();
    return;
  }
  try {
    const payload = jwt.verify(token, getJwtSecret()) as { sub?: string };
    if (payload.sub) {
      const user = loadUserById(payload.sub);
      req.authUser = user && user.status === 'active' ? user : null;
    } else {
      req.authUser = null;
    }
  } catch {
    req.authUser = null;
  }
  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  optionalAuth(req, res, () => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (req.authUser.status !== 'active') {
      res.status(403).json({ error: `Account is ${req.authUser.status}.` });
      return;
    }
    next();
  });
}

export function requireDeveloper(req: Request, res: Response, next: NextFunction): void {
  optionalAuth(req, res, () => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Developer authentication required.' });
      return;
    }
    const isDev = req.authUser.roles.includes('developer') || req.authUser.roles.includes('admin');
    if (!isDev) {
      res.status(403).json({ error: 'Forbidden: Developer role required.' });
      return;
    }
    next();
  });
}

export function logAdminAction(
  admin: AuthUser,
  action: string,
  targetType: string,
  targetId: string | null,
  details: Record<string, unknown> = {}
): void {
  db.prepare(`
    INSERT INTO admin_activity_logs (id, admin_id, admin_email, action, target_type, target_id, details)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    crypto.randomUUID(),
    admin.id,
    admin.email ?? admin.username,
    action,
    targetType,
    targetId,
    JSON.stringify(details)
  );
}

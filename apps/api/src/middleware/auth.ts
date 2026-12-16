import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { AdminRole, hasPermission } from '@matina/shared';
import { ADMIN_JWT_AUDIENCE, getAdminJwtSecret, getAdminOrigins, JWT_ISSUER } from '../lib/env';

export interface AdminJwtPayload {
  sub: string;
  email: string;
  name: string;
  role: AdminRole;
}

declare global {
  namespace Express {
    interface Request {
      admin?: AdminJwtPayload;
    }
  }
}

export const ADMIN_COOKIE_NAME = 'matina_admin_token';

export function adminCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'strict' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    ...(process.env.ADMIN_COOKIE_DOMAIN ? { domain: process.env.ADMIN_COOKIE_DOMAIN } : {}),
  };
}

/**
 * CSRF protection for cookie-authenticated admin routes (audit F-05):
 * - a browser Origin header, when present, must be an admin origin (blocks the storefront
 *   or any other allowed CORS origin from using an admin's cookie);
 * - state-changing requests must carry the X-Matina-Admin header, which a plain HTML form
 *   cannot set and which forces a CORS preflight for other sites.
 */
export function adminCsrfGuard(req: Request, res: Response, next: NextFunction) {
  const origin = req.headers.origin;
  if (origin && !getAdminOrigins().includes(origin.replace(/\/+$/, ''))) {
    return res.status(403).json({ error: 'Request origin not allowed' });
  }
  const safeMethod = ['GET', 'HEAD', 'OPTIONS'].includes(req.method);
  if (!safeMethod && req.headers['x-matina-admin'] !== '1') {
    return res.status(403).json({ error: 'Missing CSRF header' });
  }
  return next();
}

export function signAdminToken(payload: AdminJwtPayload): string {
  return jwt.sign({ ...payload, type: 'admin' }, getAdminJwtSecret(), {
    expiresIn: '7d',
    issuer: JWT_ISSUER,
    audience: ADMIN_JWT_AUDIENCE,
  });
}

export function requireAdminAuth(req: Request, res: Response, next: NextFunction) {
  // Cookie only: admin tokens are never exposed to JavaScript (audit F-05).
  const token = req.cookies?.[ADMIN_COOKIE_NAME];

  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  try {
    const decoded = jwt.verify(token, getAdminJwtSecret(), {
      algorithms: ['HS256'],
      issuer: JWT_ISSUER,
      audience: ADMIN_JWT_AUDIENCE,
    }) as AdminJwtPayload & { type?: string };
    if (decoded.type !== 'admin') {
      return res.status(401).json({ error: 'Invalid or expired session' });
    }
    req.admin = {
      sub: decoded.sub,
      email: decoded.email,
      name: decoded.name,
      role: decoded.role,
    };
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session' });
  }
}

export function requirePermission(permission: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.admin) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (!hasPermission(req.admin.role, permission)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    return next();
  };
}

/** Allows the request if the admin holds at least one of the given permissions. */
export function requireAnyPermission(permissions: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.admin) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (!permissions.some((p) => hasPermission(req.admin!.role, p))) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    return next();
  };
}

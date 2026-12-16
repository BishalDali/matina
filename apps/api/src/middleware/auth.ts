import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { AdminRole, hasPermission } from '@matina/shared';
import { prisma } from '../lib/prisma';
import { ADMIN_JWT_AUDIENCE, getAdminJwtSecret, getAdminOrigins, JWT_ISSUER } from '../lib/env';

export interface AdminJwtPayload {
  sub: string;
  email: string;
  name: string;
  role: AdminRole;
}

interface AdminTokenClaims {
  sub: string;
  ver: number;
  type: 'admin';
}

export const ADMIN_SESSION_HOURS = 12;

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

export function signAdminToken(admin: { id: string; tokenVersion: number }): string {
  const claims: AdminTokenClaims = { sub: admin.id, ver: admin.tokenVersion, type: 'admin' };
  return jwt.sign(claims, getAdminJwtSecret(), {
    expiresIn: `${ADMIN_SESSION_HOURS}h`,
    issuer: JWT_ISSUER,
    audience: ADMIN_JWT_AUDIENCE,
  });
}

/** Verifies the token signature and claims only; does not check the database. */
export function verifyAdminToken(token: string): AdminTokenClaims | null {
  try {
    const decoded = jwt.verify(token, getAdminJwtSecret(), {
      algorithms: ['HS256'],
      issuer: JWT_ISSUER,
      audience: ADMIN_JWT_AUDIENCE,
    }) as Partial<AdminTokenClaims>;
    if (decoded.type !== 'admin' || typeof decoded.sub !== 'string' || typeof decoded.ver !== 'number') {
      return null;
    }
    return decoded as AdminTokenClaims;
  } catch {
    return null;
  }
}

/** Resolves the signed-in, active admin from the cookie, or null. */
export async function getAdminFromRequest(req: Request): Promise<AdminJwtPayload | null> {
  // Cookie only: admin tokens are never exposed to JavaScript (audit F-05).
  const token = req.cookies?.[ADMIN_COOKIE_NAME];
  const claims = token ? verifyAdminToken(token) : null;
  if (!claims) return null;
  const admin = await prisma.adminUser.findUnique({
    where: { id: claims.sub },
    select: { id: true, email: true, name: true, role: true, isActive: true, tokenVersion: true },
  });
  if (!admin || !admin.isActive || admin.tokenVersion !== claims.ver) return null;
  return { sub: admin.id, email: admin.email, name: admin.name, role: admin.role };
}

/**
 * Admin session check (audits F-02, F-07): valid admin token from the cookie, admin still
 * exists and is active, token version matches, and role/name come from the database.
 */
export async function requireAdminAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const admin = await getAdminFromRequest(req);
    if (!admin) {
      return res.status(401).json({ error: 'Invalid or expired session' });
    }
    req.admin = admin;
    return next();
  } catch (err) {
    return next(err);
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

import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { AdminRole, hasPermission } from '@matina/shared';
import { ADMIN_JWT_AUDIENCE, getAdminJwtSecret, JWT_ISSUER } from '../lib/env';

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

export function signAdminToken(payload: AdminJwtPayload): string {
  return jwt.sign({ ...payload, type: 'admin' }, getAdminJwtSecret(), {
    expiresIn: '7d',
    issuer: JWT_ISSUER,
    audience: ADMIN_JWT_AUDIENCE,
  });
}

export function requireAdminAuth(req: Request, res: Response, next: NextFunction) {
  const token =
    req.cookies?.matina_admin_token ||
    (req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7)
      : undefined);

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

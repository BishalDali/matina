import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { CUSTOMER_JWT_AUDIENCE, getCustomerJwtSecret, JWT_ISSUER } from '../lib/env';

export interface CustomerJwtPayload {
  sub: string;
  phone: string;
  fullName: string;
  email: string | null;
  type: 'customer';
}

declare global {
  namespace Express {
    interface Request {
      customer?: CustomerJwtPayload;
    }
  }
}

export function signCustomerToken(payload: Omit<CustomerJwtPayload, 'type'>): string {
  return jwt.sign({ ...payload, type: 'customer' }, getCustomerJwtSecret(), {
    expiresIn: '30d',
    issuer: JWT_ISSUER,
    audience: CUSTOMER_JWT_AUDIENCE,
  });
}

/** Returns the verified customer session from the cookie/header, or null. */
export function getCustomerFromRequest(req: Request): CustomerJwtPayload | null {
  const token =
    req.cookies?.matina_customer_token ||
    (req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7)
      : undefined);
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, getCustomerJwtSecret(), {
      algorithms: ['HS256'],
      issuer: JWT_ISSUER,
      audience: CUSTOMER_JWT_AUDIENCE,
    }) as CustomerJwtPayload;
    return decoded.type === 'customer' ? decoded : null;
  } catch {
    return null;
  }
}

export function requireCustomerAuth(req: Request, res: Response, next: NextFunction) {
  const hasToken = Boolean(req.cookies?.matina_customer_token || req.headers.authorization);
  if (!hasToken) {
    return res.status(401).json({ error: 'Please sign in to place an order.' });
  }
  const customer = getCustomerFromRequest(req);
  if (!customer) {
    return res.status(401).json({ error: 'Session expired. Please sign in again.' });
  }
  req.customer = customer;
  return next();
}

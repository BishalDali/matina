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

export function requireCustomerAuth(req: Request, res: Response, next: NextFunction) {
  const token =
    req.cookies?.matina_customer_token ||
    (req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7)
      : undefined);

  if (!token) {
    return res.status(401).json({ error: 'Please sign in to place an order.' });
  }

  try {
    const decoded = jwt.verify(token, getCustomerJwtSecret(), {
      algorithms: ['HS256'],
      issuer: JWT_ISSUER,
      audience: CUSTOMER_JWT_AUDIENCE,
    }) as CustomerJwtPayload;
    if (decoded.type !== 'customer') {
      return res.status(401).json({ error: 'Invalid customer session.' });
    }
    req.customer = decoded;
    return next();
  } catch {
    return res.status(401).json({ error: 'Session expired. Please sign in again.' });
  }
}

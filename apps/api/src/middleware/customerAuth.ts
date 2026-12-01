import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';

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

const JWT_SECRET = process.env.JWT_SECRET || 'dev-matina-jwt-secret-change-me';

export function signCustomerToken(payload: Omit<CustomerJwtPayload, 'type'>): string {
  return jwt.sign({ ...payload, type: 'customer' }, JWT_SECRET, { expiresIn: '30d' });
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
    const decoded = jwt.verify(token, JWT_SECRET) as CustomerJwtPayload;
    if (decoded.type !== 'customer') {
      return res.status(401).json({ error: 'Invalid customer session.' });
    }
    req.customer = decoded;
    return next();
  } catch {
    return res.status(401).json({ error: 'Session expired. Please sign in again.' });
  }
}

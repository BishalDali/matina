import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { customerLoginSchema, customerRegisterSchema } from '@matina/shared';
import { prisma } from '../lib/prisma';
import {
  requireCustomerAuth,
  signCustomerToken,
} from '../middleware/customerAuth';

export const customerAuthRouter = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: { error: 'Too many authentication attempts. Please try again later.' },
});

function setCustomerCookie(res: any, token: string) {
  res.cookie('matina_customer_token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });
}

customerAuthRouter.post('/auth/register', authLimiter, async (req, res, next) => {
  try {
    const input = customerRegisterSchema.parse(req.body);
    const existing = await prisma.customer.findUnique({
      where: { phone: input.phone },
    });

    if (existing && existing.passwordHash) {
      return res.status(409).json({
        error: 'An account with this mobile number already exists. Please sign in.',
      });
    }

    const passwordHash = await bcrypt.hash(input.password, 12);

    const customer = existing
      ? await prisma.customer.update({
          where: { id: existing.id },
          data: {
            fullName: input.fullName,
            email: input.email || existing.email,
            passwordHash,
          },
        })
      : await prisma.customer.create({
          data: {
            fullName: input.fullName,
            phone: input.phone,
            email: input.email || null,
            passwordHash,
          },
        });

    const token = signCustomerToken({
      sub: customer.id,
      phone: customer.phone,
      fullName: customer.fullName,
      email: customer.email,
    });
    setCustomerCookie(res, token);

    res.status(201).json({
      token,
      customer: {
        id: customer.id,
        fullName: customer.fullName,
        phone: customer.phone,
        email: customer.email,
      },
    });
  } catch (err) {
    next(err);
  }
});

customerAuthRouter.post('/auth/login', authLimiter, async (req, res, next) => {
  try {
    const input = customerLoginSchema.parse(req.body);
    const normalizedPhone = input.identifier
      .replace(/[\s-]/g, '')
      .replace(/^\+977/, '');

    const customer = await prisma.customer.findFirst({
      where: {
        OR: [
          { phone: normalizedPhone },
          { email: { equals: input.identifier.trim(), mode: 'insensitive' } },
        ],
      },
    });

    if (!customer || !customer.passwordHash) {
      return res.status(401).json({ error: 'Invalid mobile number/email or password.' });
    }

    const valid = await bcrypt.compare(input.password, customer.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid mobile number/email or password.' });
    }

    const token = signCustomerToken({
      sub: customer.id,
      phone: customer.phone,
      fullName: customer.fullName,
      email: customer.email,
    });
    setCustomerCookie(res, token);

    res.json({
      token,
      customer: {
        id: customer.id,
        fullName: customer.fullName,
        phone: customer.phone,
        email: customer.email,
      },
    });
  } catch (err) {
    next(err);
  }
});

customerAuthRouter.post('/auth/logout', (_req, res) => {
  res.clearCookie('matina_customer_token');
  res.json({ ok: true });
});

customerAuthRouter.get('/auth/me', requireCustomerAuth, async (req, res, next) => {
  try {
    const customer = await prisma.customer.findUnique({
      where: { id: req.customer!.sub },
      select: { id: true, fullName: true, phone: true, email: true, createdAt: true },
    });
    if (!customer) {
      return res.status(401).json({ error: 'Customer not found' });
    }
    res.json({ customer });
  } catch (err) {
    next(err);
  }
});

customerAuthRouter.get('/auth/orders', requireCustomerAuth, async (req, res, next) => {
  try {
    const orders = await prisma.order.findMany({
      where: { customerId: req.customer!.sub },
      orderBy: { createdAt: 'desc' },
      include: {
        items: true,
        history: { orderBy: { createdAt: 'asc' } },
      },
    });
    res.json(
      orders.map((o) => {
        const fallbackTrackingUrl =
          [...o.history]
            .reverse()
            .find((h) => h.note && /^https?:\/\//i.test(h.note.trim()))
            ?.note?.trim() ?? null;
        return {
          ...o,
          trackingUrl: o.trackingUrl || fallbackTrackingUrl,
        };
      })
    );
  } catch (err) {
    next(err);
  }
});

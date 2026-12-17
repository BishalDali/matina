import { Response, Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import {
  customerLoginSchema,
  customerRegisterSchema,
  forgotPasswordSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from '@matina/shared';
import { prisma } from '../lib/prisma';
import { getCustomerJwtSecret, JWT_ISSUER } from '../lib/env';
import {
  consumeOtp,
  issueOtp,
  maskEmail,
  OTP_ERROR_MESSAGES,
  OTP_RESEND_COOLDOWN_S,
  otpCooldownSeconds,
  OtpRateLimitError,
} from '../lib/otp';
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

// Code entry and code requests, per IP. Per-account limits live in lib/otp.ts.
const otpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { error: 'Too many attempts. Please wait a few minutes and try again.' },
});

function setCustomerCookie(res: Response, token: string) {
  res.cookie('matina_customer_token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });
}

type SessionCustomer = {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
  tokenVersion: number;
};

/** Signs the customer in: sets the session cookie and returns the response body. */
function startSession(res: Response, customer: SessionCustomer) {
  const token = signCustomerToken({
    sub: customer.id,
    phone: customer.phone,
    fullName: customer.fullName,
    email: customer.email,
    tv: customer.tokenVersion,
  });
  setCustomerCookie(res, token);
  return {
    token,
    customer: {
      id: customer.id,
      fullName: customer.fullName,
      phone: customer.phone,
      email: customer.email,
    },
  };
}

// Short-lived proof that the holder just registered or entered the right password, used
// only to finish email verification. It is not a session.
const PENDING_AUDIENCE = 'matina-email-verification';

function signPendingToken(customerId: string): string {
  return jwt.sign({ sub: customerId, type: 'email_verification' }, getCustomerJwtSecret(), {
    expiresIn: '30m',
    issuer: JWT_ISSUER,
    audience: PENDING_AUDIENCE,
  });
}

function readPendingToken(token: string): string | null {
  try {
    const decoded = jwt.verify(token, getCustomerJwtSecret(), {
      algorithms: ['HS256'],
      issuer: JWT_ISSUER,
      audience: PENDING_AUDIENCE,
    }) as { sub?: string; type?: string };
    return decoded.type === 'email_verification' && decoded.sub ? decoded.sub : null;
  } catch {
    return null;
  }
}

const EXPIRED_PENDING = {
  error: 'This verification session has expired. Please sign in again to get a new code.',
  restart: true,
};

/**
 * Sends a verification code unless one was sent moments ago, and returns what the
 * storefront needs to show the code step.
 */
async function startVerification(customer: { id: string; email: string; fullName: string }) {
  let emailSent = true;
  try {
    await issueOtp(customer, 'verify_email');
  } catch (err) {
    if (!(err instanceof OtpRateLimitError)) {
      console.error('[mail] verification code email failed:', (err as Error).message);
      emailSent = false;
    }
  }
  return {
    verificationRequired: true as const,
    pendingToken: signPendingToken(customer.id),
    email: maskEmail(customer.email),
    emailSent,
    resendInSeconds: emailSent ? Math.max(await otpCooldownSeconds(customer.id, 'verify_email'), 0) : 0,
  };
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

    const emailTaken = await prisma.customer.findFirst({
      where: {
        email: { equals: input.email, mode: 'insensitive' },
        passwordHash: { not: null },
        ...(existing ? { id: { not: existing.id } } : {}),
      },
      select: { id: true },
    });
    if (emailTaken) {
      return res.status(409).json({
        error: 'An account with this email already exists. Please sign in.',
      });
    }

    const passwordHash = await bcrypt.hash(input.password, 12);

    // SECURITY (F-01): a password-less record is created for phone/Instagram/walk-in
    // orders. Email verification proves the email, not the phone, so the record is
    // reused only as an empty shell: every order, cart and wishlist link from before
    // registration is detached first, and any stored contact data is replaced. Staff
    // still see those orders by phone in the admin panel.
    const accountData = {
      fullName: input.fullName,
      email: input.email,
      passwordHash,
      emailVerificationRequired: true,
      emailVerifiedAt: null,
    };
    const customer = existing
      ? await prisma.$transaction(async (tx) => {
          await tx.order.updateMany({
            where: { customerId: existing.id },
            data: { customerId: null },
          });
          await tx.cart.updateMany({
            where: { customerId: existing.id },
            data: { customerId: null },
          });
          await tx.wishlistItem.deleteMany({ where: { customerId: existing.id } });
          return tx.customer.update({
            where: { id: existing.id },
            data: { ...accountData, savedAddressesJson: [] },
          });
        })
      : await prisma.customer.create({
          data: { ...accountData, phone: input.phone },
        });

    // No session yet: the account works once the emailed code is entered.
    res.status(201).json(
      await startVerification({ id: customer.id, email: input.email, fullName: customer.fullName })
    );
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
        passwordHash: { not: null },
      },
    });

    if (!customer || !customer.passwordHash) {
      return res.status(401).json({ error: 'Invalid mobile number/email or password.' });
    }

    const valid = await bcrypt.compare(input.password, customer.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid mobile number/email or password.' });
    }

    if (customer.emailVerificationRequired && !customer.emailVerifiedAt) {
      if (!customer.email) {
        return res.status(403).json({ error: 'Please contact us to finish setting up this account.' });
      }
      return res.json(
        await startVerification({ id: customer.id, email: customer.email, fullName: customer.fullName })
      );
    }

    res.json(startSession(res, customer));
  } catch (err) {
    next(err);
  }
});

customerAuthRouter.post('/auth/verify-email', otpLimiter, async (req, res, next) => {
  try {
    const input = verifyEmailSchema.parse(req.body);
    const customerId = readPendingToken(input.pendingToken);
    if (!customerId) return res.status(400).json(EXPIRED_PENDING);

    const result = await consumeOtp(customerId, 'verify_email', input.code);
    if (result !== 'ok') return res.status(400).json({ error: OTP_ERROR_MESSAGES[result] });

    const customer = await prisma.customer.update({
      where: { id: customerId },
      data: { emailVerifiedAt: new Date() },
    });
    res.json(startSession(res, customer));
  } catch (err) {
    next(err);
  }
});

customerAuthRouter.post('/auth/verify-email/resend', otpLimiter, async (req, res, next) => {
  try {
    const input = resendVerificationSchema.parse(req.body);
    const customerId = readPendingToken(input.pendingToken);
    if (!customerId) return res.status(400).json(EXPIRED_PENDING);

    const customer = await prisma.customer.findUnique({ where: { id: customerId } });
    if (!customer?.email) return res.status(400).json(EXPIRED_PENDING);
    if (customer.emailVerifiedAt) {
      return res.status(400).json({ error: 'Your email is already verified. Please sign in.', restart: true });
    }

    try {
      await issueOtp({ id: customer.id, email: customer.email, fullName: customer.fullName }, 'verify_email');
    } catch (err) {
      if (err instanceof OtpRateLimitError) {
        return res.status(429).json({ error: err.message, resendInSeconds: err.retryAfterSeconds });
      }
      console.error('[mail] verification code email failed:', (err as Error).message);
      return res.status(502).json({ error: 'We could not send the email right now. Please try again in a minute.' });
    }
    res.json({ ok: true, email: maskEmail(customer.email), resendInSeconds: OTP_RESEND_COOLDOWN_S });
  } catch (err) {
    next(err);
  }
});

/** Finds a password account by email or mobile number, for password reset. */
async function findAccountByIdentifier(identifier: string) {
  const trimmed = identifier.trim();
  const phone = trimmed.replace(/[\s-]/g, '').replace(/^\+977/, '');
  const matches = await prisma.customer.findMany({
    where: {
      passwordHash: { not: null },
      email: { not: null },
      OR: [{ phone }, { email: { equals: trimmed, mode: 'insensitive' } }],
    },
    orderBy: [{ emailVerifiedAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'asc' }],
    take: 1,
  });
  return matches[0] ?? null;
}

customerAuthRouter.post('/auth/password/forgot', otpLimiter, async (req, res, next) => {
  try {
    const input = forgotPasswordSchema.parse(req.body);
    const customer = await findAccountByIdentifier(input.identifier);
    if (customer?.email) {
      try {
        await issueOtp({ id: customer.id, email: customer.email, fullName: customer.fullName }, 'reset_password');
      } catch (err) {
        if (err instanceof OtpRateLimitError) {
          return res.status(429).json({ error: err.message, resendInSeconds: err.retryAfterSeconds });
        }
        console.error('[mail] password reset email failed:', (err as Error).message);
        return res.status(502).json({ error: 'We could not send the email right now. Please try again in a minute.' });
      }
    }
    // Same answer whether or not an account exists, so this cannot be used to look up accounts.
    res.json({
      ok: true,
      message: 'If an account matches, we have emailed a 6-digit code to its email address.',
      resendInSeconds: OTP_RESEND_COOLDOWN_S,
    });
  } catch (err) {
    next(err);
  }
});

customerAuthRouter.post('/auth/password/reset', otpLimiter, async (req, res, next) => {
  try {
    const input = resetPasswordSchema.parse(req.body);
    const customer = await findAccountByIdentifier(input.identifier);
    if (!customer) return res.status(400).json({ error: OTP_ERROR_MESSAGES.invalid });

    const result = await consumeOtp(customer.id, 'reset_password', input.code);
    if (result !== 'ok') return res.status(400).json({ error: OTP_ERROR_MESSAGES[result] });

    const updated = await prisma.customer.update({
      where: { id: customer.id },
      data: {
        passwordHash: await bcrypt.hash(input.password, 12),
        // Ends every existing session for this account.
        tokenVersion: { increment: 1 },
        // The code arrived by email, so the address is proven.
        emailVerifiedAt: customer.emailVerifiedAt ?? new Date(),
      },
    });
    res.json(startSession(res, updated));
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

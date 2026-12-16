import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import {
  adminChangePasswordSchema,
  adminLoginSchema,
  adminUserCreateSchema,
} from '@matina/shared';
import { prisma } from '../lib/prisma';
import {
  ADMIN_COOKIE_NAME,
  ADMIN_SESSION_HOURS,
  adminCookieOptions,
  verifyAdminToken,
  requireAdminAuth,
  requirePermission,
  signAdminToken,
} from '../middleware/auth';

export const adminAuthRouter = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { error: 'Too many login attempts. Please wait and try again.' },
});

adminAuthRouter.post('/auth/login', loginLimiter, async (req, res, next) => {
  try {
    const { email, password } = adminLoginSchema.parse(req.body);
    const user = await prisma.adminUser.findUnique({ where: { email } });

    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    await prisma.adminUser.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const token = signAdminToken(user);

    res.cookie(ADMIN_COOKIE_NAME, token, {
      ...adminCookieOptions(),
      maxAge: ADMIN_SESSION_HOURS * 60 * 60 * 1000,
    });

    // The token is only ever sent as an httpOnly cookie, never in the body (audit F-05).
    res.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (err) {
    next(err);
  }
});

adminAuthRouter.post('/auth/logout', async (req, res, next) => {
  try {
    // Revoke every session of this admin, not just this browser's cookie.
    const claims = req.cookies?.[ADMIN_COOKIE_NAME]
      ? verifyAdminToken(req.cookies[ADMIN_COOKIE_NAME])
      : null;
    if (claims) {
      await prisma.adminUser.updateMany({
        where: { id: claims.sub, tokenVersion: claims.ver },
        data: { tokenVersion: { increment: 1 } },
      });
    }
    res.clearCookie(ADMIN_COOKIE_NAME, adminCookieOptions());
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

adminAuthRouter.post('/auth/change-password', requireAdminAuth, loginLimiter, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = adminChangePasswordSchema.parse(req.body);
    const user = await prisma.adminUser.findUniqueOrThrow({ where: { id: req.admin!.sub } });
    const valid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!valid) {
      return res.status(400).json({ error: 'Current password is incorrect' });
    }
    const updated = await prisma.adminUser.update({
      where: { id: user.id },
      data: {
        passwordHash: await bcrypt.hash(newPassword, 12),
        tokenVersion: { increment: 1 },
      },
    });
    // Other sessions are now revoked; keep this one signed in with a fresh token.
    res.cookie(ADMIN_COOKIE_NAME, signAdminToken(updated), {
      ...adminCookieOptions(),
      maxAge: ADMIN_SESSION_HOURS * 60 * 60 * 1000,
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

adminAuthRouter.get('/auth/me', requireAdminAuth, (req, res) => {
  res.json({ user: req.admin });
});

adminAuthRouter.get(
  '/users',
  requireAdminAuth,
  requirePermission('*'),
  async (_req, res, next) => {
    try {
      const users = await prisma.adminUser.findMany({
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
          lastLoginAt: true,
          createdAt: true,
        },
      });
      res.json(users);
    } catch (err) {
      next(err);
    }
  }
);

adminAuthRouter.post(
  '/users',
  requireAdminAuth,
  requirePermission('*'),
  async (req, res, next) => {
    try {
      const input = adminUserCreateSchema.parse(req.body);
      const passwordHash = await bcrypt.hash(input.password, 12);
      const user = await prisma.adminUser.create({
        data: {
          name: input.name,
          email: input.email,
          passwordHash,
          role: input.role,
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
          createdAt: true,
        },
      });
      res.status(201).json(user);
    } catch (err) {
      next(err);
    }
  }
);

adminAuthRouter.patch(
  '/users/:id',
  requireAdminAuth,
  requirePermission('*'),
  async (req, res, next) => {
    try {
      const { role, isActive } = req.body as {
        role?: 'super_admin' | 'manager' | 'order_staff' | 'content_staff';
        isActive?: boolean;
      };
      const updated = await prisma.adminUser.update({
        where: { id: req.params.id },
        data: {
          ...(role !== undefined ? { role } : {}),
          ...(isActive !== undefined ? { isActive } : {}),
          // Any role or status change ends the admin's existing sessions.
          ...(role !== undefined || isActive !== undefined
            ? { tokenVersion: { increment: 1 } }
            : {}),
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
        },
      });
      res.json(updated);
    } catch (err) {
      next(err);
    }
  }
);

adminAuthRouter.delete(
  '/users/:id',
  requireAdminAuth,
  requirePermission('*'),
  async (req, res, next) => {
    try {
      if (req.admin?.sub === req.params.id) {
        return res.status(400).json({ error: 'Cannot delete your own active account' });
      }
      await prisma.adminUser.delete({ where: { id: req.params.id } });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

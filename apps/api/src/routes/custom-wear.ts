import { Router } from 'express';
import path from 'path';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { nepalPhoneSchema } from '@matina/shared';
import { prisma } from '../lib/prisma';
import { requireAdminAuth, requirePermission } from '../middleware/auth';
import { requireCustomerAuth } from '../middleware/customerAuth';
import { getApiPublicUrl, isOwnUploadUrl } from '../lib/env';
import {
  imageUpload,
  PUBLIC_UPLOAD_DIR,
  storeImageAsWebp,
} from '../lib/uploads';

export const customWearRouter = Router();

const customUploadDir = path.join(PUBLIC_UPLOAD_DIR, 'custom-designs');

const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { error: 'Too many design uploads. Please try again later.' },
});

// Per-customer daily cap on design uploads.
const dailyUploadCap = rateLimit({
  windowMs: 24 * 60 * 60 * 1000,
  max: 30,
  keyGenerator: (req) => `customer:${req.customer?.sub ?? req.ip}`,
  message: { error: 'Daily design upload limit reached. Please try again tomorrow.' },
});

const designUpload = imageUpload(10 * 1024 * 1024);

const coord = z.number().finite().min(-1000).max(1000);
const scale = z.number().finite().min(0.01).max(20);
const rotation = z.number().finite().min(-360).max(360);
const hexColour = z.string().regex(/^#[0-9A-Fa-f]{6}$/);
const ownDesignUrl = z
  .string()
  .trim()
  .max(500)
  .refine((v) => isOwnUploadUrl(v, 'custom-designs'), {
    message: 'Design image must be uploaded through the design uploader.',
  });

const requestLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  message: { error: 'Too many custom requests. Please try again later.' },
});

const customRequestSchema = z.object({
  templateId: z.string().min(1),
  colourName: z.string().trim().min(1).max(60),
  colourHex: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  size: z.string().trim().min(1).max(20),
  quantity: z.number().int().min(1).max(100).default(1),
  placement: z.enum(['front', 'back']).default('front'),
  designImageUrl: z
    .string()
    .trim()
    .max(500)
    .refine((v) => v === '' || isOwnUploadUrl(v, 'custom-designs'), {
      message: 'Design image must be uploaded through the design uploader.',
    })
    .optional()
    .nullable(),
  customText: z.string().trim().max(120).optional().nullable(),
  // Only known, bounded fields are stored (audit F-12).
  designConfig: z
    .object({
      x: coord.optional(),
      y: coord.optional(),
      scale: scale.optional(),
      rotation: rotation.optional(),
      textColor: hexColour.optional(),
      artwork: z
        .object({
          url: ownDesignUrl,
          x: coord,
          y: coord,
          scale,
          rotation,
          opacity: z.number().min(0).max(1),
          flipX: z.boolean(),
        })
        .strip()
        .nullable()
        .optional(),
      textLayers: z
        .array(
          z
            .object({
              id: z.string().max(40),
              text: z.string().max(120),
              x: coord,
              y: coord,
              scale,
              rotation,
              color: hexColour,
              fontFamily: z.enum(['serif', 'sans', 'mono']),
              fontSize: z.number().min(4).max(200),
            })
            .strip()
        )
        .max(10)
        .optional(),
    })
    .strip()
    .optional()
    .default({}),
  customerName: z.string().trim().min(2).max(120),
  phone: nepalPhoneSchema,
  email: z.string().trim().email().optional().or(z.literal('')),
  deliveryAddress: z.string().trim().min(5).max(300),
  notes: z.string().trim().max(500).optional().default(''),
});

// Public: list active customizable garment templates
customWearRouter.get('/custom-wear/templates', async (_req, res, next) => {
  try {
    const templates = await prisma.customWearTemplate.findMany({
      where: { isActive: true },
      orderBy: { displayOrder: 'asc' },
    });
    res.json(templates);
  } catch (err) {
    next(err);
  }
});

// Public: upload customer artwork
customWearRouter.post(
  '/custom-wear/upload',
  uploadLimiter,
  requireCustomerAuth,
  dailyUploadCap,
  designUpload.single('file'),
  async (req, res, next) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No design file provided' });
      }
      const filename = await storeImageAsWebp({
        buffer: req.file.buffer,
        allowed: ['jpeg', 'png', 'webp'],
        dir: customUploadDir,
        quality: 95,
      });
      res.status(201).json({
        url: `${getApiPublicUrl()}/uploads/custom-designs/${filename}`,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Public: submit custom wear request
customWearRouter.post('/custom-wear/requests', requestLimiter, requireCustomerAuth, async (req, res, next) => {
  try {
    const input = customRequestSchema.parse(req.body);
    if (!input.designImageUrl && !input.customText) {
      return res.status(400).json({
        error: 'Please upload a design image or add custom text.',
      });
    }

    const template = await prisma.customWearTemplate.findUnique({
      where: { id: input.templateId },
    });
    if (!template || !template.isActive) {
      return res.status(404).json({ error: 'Selected garment mockup not found' });
    }

    const requestNumber = `MTN-C-${new Date().getFullYear()}-${Math.floor(
      10000 + Math.random() * 90000
    )}`;

    const created = await prisma.customOrderRequest.create({
      data: {
        requestNumber,
        templateId: template.id,
        garmentType: template.garmentType,
        colourName: input.colourName,
        colourHex: input.colourHex,
        size: input.size,
        quantity: input.quantity,
        placement: input.placement,
        designImageUrl: input.designImageUrl || null,
        customText: input.customText || null,
        designConfig: input.designConfig as any,
        customerName: input.customerName,
        phone: input.phone,
        email: input.email || null,
        deliveryAddress: input.deliveryAddress,
        notes: input.notes || null,
        estimatedPriceNpr: template.basePriceNpr * input.quantity,
        status: 'pending_review',
      },
      include: { template: true },
    });

    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

// Admin: list & manage custom design requests
customWearRouter.get(
  '/admin/custom-orders',
  requireAdminAuth,
  requirePermission('orders:read'),
  async (req, res, next) => {
    try {
      const status = req.query.status as string | undefined;
      const items = await prisma.customOrderRequest.findMany({
        where: status ? { status } : undefined,
        orderBy: { createdAt: 'desc' },
        include: { template: { select: { name: true, garmentType: true } } },
      });
      res.json(items);
    } catch (err) {
      next(err);
    }
  }
);

customWearRouter.patch(
  '/admin/custom-orders/:id',
  requireAdminAuth,
  requirePermission('orders:write'),
  async (req, res, next) => {
    try {
      const { status, internalNotes } = req.body as {
        status?: string;
        internalNotes?: string;
      };
      const updated = await prisma.customOrderRequest.update({
        where: { id: req.params.id },
        data: {
          ...(status !== undefined ? { status } : {}),
          ...(internalNotes !== undefined ? { internalNotes } : {}),
        },
      });
      res.json(updated);
    } catch (err) {
      next(err);
    }
  }
);

customWearRouter.delete(
  '/admin/custom-orders/:id',
  requireAdminAuth,
  requirePermission('orders:write'),
  async (req, res, next) => {
    try {
      await prisma.customOrderRequest.delete({ where: { id: req.params.id } });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

// Admin: manage customizable garment templates
customWearRouter.get(
  '/admin/custom-templates',
  requireAdminAuth,
  requirePermission('products:read'),
  async (_req, res, next) => {
    try {
      res.json(
        await prisma.customWearTemplate.findMany({
          orderBy: { displayOrder: 'asc' },
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

customWearRouter.post(
  '/admin/custom-templates',
  requireAdminAuth,
  requirePermission('products:write'),
  async (req, res, next) => {
    try {
      res.status(201).json(
        await prisma.customWearTemplate.create({ data: req.body })
      );
    } catch (err) {
      next(err);
    }
  }
);

customWearRouter.patch(
  '/admin/custom-templates/:id',
  requireAdminAuth,
  requirePermission('products:write'),
  async (req, res, next) => {
    try {
      res.json(
        await prisma.customWearTemplate.update({
          where: { id: req.params.id },
          data: req.body,
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

customWearRouter.delete(
  '/admin/custom-templates/:id',
  requireAdminAuth,
  requirePermission('products:write'),
  async (req, res, next) => {
    try {
      await prisma.customWearTemplate.delete({ where: { id: req.params.id } });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

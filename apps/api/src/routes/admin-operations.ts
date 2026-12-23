import { Router } from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import { orderStatusUpdateSchema } from '@matina/shared';
import { prisma } from '../lib/prisma';
import { calculateDeliveryFee, resolveProductPrice } from '../lib/pricing';
import { resolveBlankStockForSelection } from '../lib/blank-stock';
import { requireAdminAuth, requireAnyPermission, requirePermission } from '../middleware/auth';
import {
  createPathaoOrder,
  createPathaoStore,
  fetchPathaoStores,
  getPathaoAccessToken,
  getPathaoConfig,
  maskPathaoConfig,
  savePathaoConfig,
} from '../lib/pathao';
import { getApiPublicUrl } from '../lib/env';
import { imageUpload, PUBLIC_UPLOAD_DIR, storeImageAsWebp } from '../lib/uploads';

export const adminOperationsRouter = Router();
adminOperationsRouter.use(requireAdminAuth);

const upload = imageUpload(15 * 1024 * 1024);

adminOperationsRouter.post(
  '/uploads',
  requireAnyPermission([
    'products:write',
    'banners:write',
    'sections:write',
    'collections:write',
    'instagram:write',
    'pages:write',
  ]),
  upload.single('file'),
  async (req, res, next) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No image file provided' });
      }
      // SVG is rasterised to WebP rather than stored, so no script can ever be served.
      const filename = await storeImageAsWebp({
        buffer: req.file.buffer,
        allowed: ['jpeg', 'png', 'webp', 'svg'],
        dir: PUBLIC_UPLOAD_DIR,
        maxWidth: 1600,
      });
      res.status(201).json({ url: `${getApiPublicUrl()}/uploads/${filename}` });
    } catch (err) {
      next(err);
    }
  }
);

// Orders Management
adminOperationsRouter.get(
  '/orders',
  requirePermission('orders:read'),
  async (req, res, next) => {
    try {
      const { q, status, source } = req.query as { q?: string; status?: string; source?: string };
      const orders = await prisma.order.findMany({
        where: {
          ...(status ? { status: status as any } : {}),
          ...(source ? { source } : {}),
          ...(q
            ? {
                OR: [
                  { orderNumber: { contains: q, mode: 'insensitive' } },
                  { customerName: { contains: q, mode: 'insensitive' } },
                  { phone: { contains: q } },
                  { source: { contains: q, mode: 'insensitive' } },
                ],
              }
            : {}),
        },
        orderBy: { createdAt: 'desc' },
        include: { items: true },
      });
      res.json(orders);
    } catch (err) {
      next(err);
    }
  }
);

const adminCreateOrderSchema = z.object({
  source: z.string().trim().min(1).max(40).default('instagram'),
  customerName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(25),
  email: z.string().trim().email().optional().or(z.literal('')),
  address: z.string().trim().min(3).max(220),
  deliveryNotes: z.string().trim().max(500).optional().or(z.literal('')),
  pathaoCityId: z.number().int().positive().optional().nullable(),
  pathaoCityName: z.string().trim().max(120).optional().nullable(),
  pathaoZoneId: z.number().int().positive().optional().nullable(),
  pathaoZoneName: z.string().trim().max(120).optional().nullable(),
  pathaoAreaId: z.number().int().positive().optional().nullable(),
  pathaoAreaName: z.string().trim().max(120).optional().nullable(),
  paymentMethod: z.enum(['COD', 'FONEPAY', 'CASH', 'BANK_TRANSFER']).default('COD'),
  paymentStatus: z.enum(['pending', 'paid']).default('pending'),
  deliveryFeeNpr: z.number().int().min(0).optional().nullable(),
  discountNpr: z.number().int().min(0).default(0),
  internalNotes: z.string().trim().max(1000).optional().or(z.literal('')),
  items: z
    .array(
      z.union([
        z.object({
          isCustom: z.literal(false).optional(),
          variantId: z.string().min(1),
          productTypeId: z.string().optional().nullable(),
          quantity: z.number().int().min(1).max(100),
        }),
        z.object({
          isCustom: z.literal(true),
          customName: z.string().trim().min(1).max(160),
          colourName: z.string().trim().min(1).max(60),
          size: z.string().trim().min(1).max(30),
          productTypeName: z.string().trim().max(80).optional().nullable(),
          unitPriceNpr: z.number().int().min(0),
          quantity: z.number().int().min(1).max(100),
          blankStockId: z.string().optional().nullable(),
        }),
      ])
    )
    .min(1),
});

adminOperationsRouter.post(
  '/orders',
  requirePermission('orders:write'),
  async (req, res, next) => {
    try {
      const input = adminCreateOrderSchema.parse(req.body);
      const locationStr = input.pathaoCityName || input.address || '';
      const isValleyCity = /kathmandu|lalitpur|bhaktapur|valley/i.test(locationStr);
      const resolvedDistrict = input.pathaoCityName || (isValleyCity ? 'Kathmandu' : 'Outside Valley');
      const resolvedProvince = isValleyCity ? 'Bagmati' : 'Outside Valley';

      const createdOrder = await prisma.$transaction(async (tx) => {
        let subtotalNpr = 0;
        const orderItemsData: Array<{
          productId: string | null;
          variantId: string | null;
          productNameSnapshot: string;
          colourSnapshot: string;
          sizeSnapshot: string;
          productTypeId: string | null;
          productTypeName: string | null;
          blankStockId: string | null;
          skuSnapshot: string;
          regularPriceSnapshot: number;
          unitPriceSnapshot: number;
          quantity: number;
          lineTotalNpr: number;
        }> = [];
        const blankMovementsToLog: Array<{
          blankStockId: string;
          variantId: string | null;
          quantity: number;
          label: string;
        }> = [];
        const legacyMovementsToLog: Array<{ variantId: string; quantity: number }> = [];

        const catalogItems = input.items
          .filter((i): i is Extract<typeof i, { variantId: string }> => !i.isCustom)
          .sort((a, b) => a.variantId.localeCompare(b.variantId));
        const customItems = input.items.filter(
          (i): i is Extract<typeof i, { isCustom: true }> => Boolean(i.isCustom)
        );

        for (const item of catalogItems) {
          const variant = await tx.productVariant.findUniqueOrThrow({
            where: { id: item.variantId },
            include: {
              product: { include: { offers: true, productTypes: { include: { productType: true } } } },
            },
          });

          const resolvedBlank = await resolveBlankStockForSelection(tx, {
            categoryId: variant.product.categoryId,
            productTypeId: item.productTypeId || null,
            colourName: variant.colourName,
            size: variant.size,
            fallbackBlankStockId: variant.blankStockId,
          });
          const blankStockId = resolvedBlank?.id ?? null;

          if (blankStockId) {
            const lockedRows = await tx.$queryRaw<
              Array<{ id: string; available_qty: number; is_active: boolean }>
            >`SELECT id, available_qty, is_active FROM blank_stock WHERE id = ${blankStockId} FOR UPDATE`;
            const blank = lockedRows[0];
            if (!blank || !blank.is_active || blank.available_qty < item.quantity) {
              throw Object.assign(
                new Error(
                  `Insufficient blank stock for ${variant.product.name} (${variant.colourName}/${variant.size}).`
                ),
                { status: 409 }
              );
            }
            await tx.blankStock.update({
              where: { id: blankStockId },
              data: { availableQty: { decrement: item.quantity } },
            });
            blankMovementsToLog.push({
              blankStockId,
              variantId: variant.id,
              quantity: item.quantity,
              label: `${variant.product.name} (${variant.colourName}/${variant.size})`,
            });
          } else if (variant.blankStockId) {
            throw Object.assign(
              new Error(
                `Insufficient blank stock for ${variant.product.name} (${variant.colourName}/${variant.size}).`
              ),
              { status: 409 }
            );
          } else {
            const lockedRows = await tx.$queryRaw<
              Array<{ variant_id: string; available_qty: number }>
            >`SELECT variant_id, available_qty FROM inventory WHERE variant_id = ${item.variantId} FOR UPDATE`;
            const inv = lockedRows[0];
            if (!inv || inv.available_qty < item.quantity) {
              throw Object.assign(
                new Error(
                  `Insufficient stock for ${variant.product.name} (${variant.colourName}/${variant.size}).`
                ),
                { status: 409 }
              );
            }
            await tx.inventory.update({
              where: { variantId: variant.id },
              data: { availableQty: { decrement: item.quantity } },
            });
            legacyMovementsToLog.push({ variantId: variant.id, quantity: item.quantity });
          }

          const matchedType = item.productTypeId
            ? variant.product.productTypes.find((pt) => pt.productTypeId === item.productTypeId)
            : undefined;
          const pricing = resolveProductPrice(
            matchedType ? matchedType.priceNpr : variant.product.basePriceNpr,
            variant.priceOverrideNpr,
            variant.product.offers,
            variant.id
          );
          const lineTotalNpr = pricing.effectivePriceNpr * item.quantity;
          subtotalNpr += lineTotalNpr;

          await tx.product.update({
            where: { id: variant.productId },
            data: { salesCount: { increment: item.quantity } },
          });

          orderItemsData.push({
            productId: variant.productId,
            variantId: variant.id,
            productNameSnapshot: variant.product.name,
            colourSnapshot: variant.colourName,
            sizeSnapshot: variant.size,
            productTypeId: matchedType?.productTypeId || null,
            productTypeName: matchedType?.productType.name || null,
            blankStockId,
            skuSnapshot: variant.sku,
            regularPriceSnapshot: pricing.regularPriceNpr,
            unitPriceSnapshot: pricing.effectivePriceNpr,
            quantity: item.quantity,
            lineTotalNpr,
          });
        }

        for (const item of customItems) {
          if (item.blankStockId) {
            const lockedRows = await tx.$queryRaw<
              Array<{ id: string; available_qty: number; is_active: boolean }>
            >`SELECT id, available_qty, is_active FROM blank_stock WHERE id = ${item.blankStockId} FOR UPDATE`;
            const blank = lockedRows[0];
            if (!blank || !blank.is_active || blank.available_qty < item.quantity) {
              throw Object.assign(
                new Error(
                  `Insufficient blank stock for custom item ${item.customName} (${item.colourName}/${item.size}).`
                ),
                { status: 409 }
              );
            }
            await tx.blankStock.update({
              where: { id: item.blankStockId },
              data: { availableQty: { decrement: item.quantity } },
            });
            blankMovementsToLog.push({
              blankStockId: item.blankStockId,
              variantId: null,
              quantity: item.quantity,
              label: `${item.customName} (${item.colourName}/${item.size})`,
            });
          }

          const lineTotalNpr = item.unitPriceNpr * item.quantity;
          subtotalNpr += lineTotalNpr;
          orderItemsData.push({
            productId: null,
            variantId: null,
            productNameSnapshot: item.customName,
            colourSnapshot: item.colourName,
            sizeSnapshot: item.size,
            productTypeId: null,
            productTypeName: item.productTypeName || null,
            blankStockId: item.blankStockId || null,
            skuSnapshot: 'CUSTOM',
            regularPriceSnapshot: item.unitPriceNpr,
            unitPriceSnapshot: item.unitPriceNpr,
            quantity: item.quantity,
            lineTotalNpr,
          });
        }

        const discountNpr = Math.min(input.discountNpr || 0, subtotalNpr);
        const deliveryFeeNpr =
          typeof input.deliveryFeeNpr === 'number'
            ? input.deliveryFeeNpr
            : await calculateDeliveryFee(
                resolvedProvince,
                resolvedDistrict,
                subtotalNpr - discountNpr
              );
        const totalNpr = Math.max(0, subtotalNpr - discountNpr + deliveryFeeNpr);
        const orderNumber = `MTN-${new Date().getFullYear()}-${Math.floor(
          100000 + Math.random() * 900000
        )}`;

        // SECURITY (F-01): never overwrite an existing customer's details from an
        // admin-entered phone, and never attach the order to a registered account
        // (phone ownership is not verified). A new password-less contact record is
        // created for walk-in/social buyers; if someone later registers with that
        // phone, registration detaches these orders before issuing a session.
        const existingCustomer = await tx.customer.findUnique({
          where: { phone: input.phone },
          select: { id: true, passwordHash: true },
        });
        const linkedCustomerId = existingCustomer
          ? existingCustomer.passwordHash
            ? null
            : existingCustomer.id
          : (
              await tx.customer.create({
                data: {
                  fullName: input.customerName,
                  phone: input.phone,
                  email: input.email || null,
                },
                select: { id: true },
              })
            ).id;

        const initialStatus =
          input.paymentMethod === 'FONEPAY' && input.paymentStatus !== 'paid'
            ? 'pending_payment'
            : 'confirmed';

        const order = await tx.order.create({
          data: {
            orderNumber,
            customerId: linkedCustomerId,
            customerName: input.customerName,
            phone: input.phone,
            email: input.email || null,
            province: resolvedProvince,
            district: resolvedDistrict,
            municipality: input.address,
            wardNo: '',
            streetTole: '',
            deliveryNotes: input.deliveryNotes || null,
            pathaoCityId: input.pathaoCityId ?? null,
            pathaoCityName: input.pathaoCityName || null,
            pathaoZoneId: input.pathaoZoneId ?? null,
            pathaoZoneName: input.pathaoZoneName || null,
            pathaoAreaId: input.pathaoAreaId ?? null,
            pathaoAreaName: input.pathaoAreaName || null,
            subtotalNpr,
            discountNpr,
            deliveryFeeNpr,
            totalNpr,
            paymentMethod: input.paymentMethod,
            paymentStatus: input.paymentStatus,
            status: initialStatus,
            source: input.source,
            internalNotes: input.internalNotes || null,
            idempotencyKey: crypto.randomUUID(),
            items: { create: orderItemsData },
            history: {
              create: {
                status: initialStatus,
                note: `Order created by admin (Source: ${input.source})`,
                changedByAdminId: req.admin!.sub,
              },
            },
          },
          include: { items: true, history: true },
        });

        for (const m of blankMovementsToLog) {
          await tx.blankStockMovement.create({
            data: {
              blankStockId: m.blankStockId,
              delta: -m.quantity,
              reason: 'order_placed',
              note: `Admin order ${order.orderNumber} (${input.source}) — ${m.label}`,
              orderId: order.id,
            },
          });
        }
        for (const m of legacyMovementsToLog) {
          await tx.inventoryMovement.create({
            data: {
              variantId: m.variantId,
              delta: -m.quantity,
              reason: 'order_placed',
              note: `Admin order ${order.orderNumber} (${input.source})`,
              orderId: order.id,
            },
          });
        }

        return order;
      });

      res.status(201).json(createdOrder);
    } catch (err) {
      next(err);
    }
  }
);

adminOperationsRouter.get(
  '/orders/:id',
  requirePermission('orders:read'),
  async (req, res, next) => {
    try {
      const order = await prisma.order.findUnique({
        where: { id: req.params.id },
        include: {
          items: true,
          history: {
            orderBy: { createdAt: 'asc' },
            include: { changedByAdmin: { select: { name: true, email: true } } },
          },
        },
      });
      if (!order) return res.status(404).json({ error: 'Order not found' });
      res.json(order);
    } catch (err) {
      next(err);
    }
  }
);

adminOperationsRouter.patch(
  '/orders/:id',
  requirePermission('orders:write'),
  async (req, res, next) => {
    try {
      const parsed = adminCreateOrderSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid order payload', details: parsed.error.flatten() });
      }
      const input = parsed.data;

      const updatedOrder = await prisma.$transaction(async (tx) => {
        const existing = await tx.order.findUniqueOrThrow({
          where: { id: req.params.id },
          include: { items: true },
        });

        const shouldAdjustStock = !['cancelled', 'returned'].includes(existing.status);

        // 1. Restore stock for previous items if order is active
        if (shouldAdjustStock) {
          for (const prevItem of existing.items) {
            const variant = prevItem.variantId
              ? await tx.productVariant.findUnique({
                  where: { id: prevItem.variantId },
                  select: { blankStockId: true },
                })
              : null;
            const restoreBlankId = prevItem.blankStockId ?? variant?.blankStockId ?? null;
            if (restoreBlankId) {
              await tx.blankStock.update({
                where: { id: restoreBlankId },
                data: { availableQty: { increment: prevItem.quantity } },
              });
              await tx.blankStockMovement.create({
                data: {
                  blankStockId: restoreBlankId,
                  delta: prevItem.quantity,
                  reason: 'manual_adjustment',
                  note: `Order ${existing.orderNumber} edited — restored ${prevItem.productNameSnapshot}`,
                  orderId: existing.id,
                  adminUserId: req.admin!.sub,
                },
              });
            } else if (prevItem.variantId) {
              await tx.inventory.updateMany({
                where: { variantId: prevItem.variantId },
                data: { availableQty: { increment: prevItem.quantity } },
              });
              await tx.inventoryMovement.create({
                data: {
                  variantId: prevItem.variantId,
                  delta: prevItem.quantity,
                  reason: 'manual_adjustment',
                  note: `Order ${existing.orderNumber} edited — restored ${prevItem.productNameSnapshot}`,
                  orderId: existing.id,
                  adminUserId: req.admin!.sub,
                },
              });
            }
          }
        }

        // 2. Delete previous order items
        await tx.orderItem.deleteMany({ where: { orderId: existing.id } });

        // 3. Validate & deduct stock for new items
        let subtotalNpr = 0;
        const orderItemsData: Array<{
          productId: string | null;
          variantId: string | null;
          productNameSnapshot: string;
          colourSnapshot: string;
          sizeSnapshot: string;
          productTypeId: string | null;
          productTypeName: string | null;
          blankStockId: string | null;
          skuSnapshot: string;
          regularPriceSnapshot: number;
          unitPriceSnapshot: number;
          quantity: number;
          lineTotalNpr: number;
        }> = [];
        const blankMovementsToLog: Array<{
          blankStockId: string;
          quantity: number;
          label: string;
        }> = [];
        const legacyMovementsToLog: Array<{ variantId: string; quantity: number }> = [];

        const catalogItems = input.items
          .filter((i): i is Extract<typeof i, { isCustom?: false }> => !i.isCustom)
          .sort((a, b) => a.variantId.localeCompare(b.variantId));
        const customItems = input.items.filter(
          (i): i is Extract<typeof i, { isCustom: true }> => Boolean(i.isCustom)
        );

        for (const item of catalogItems) {
          const variant = await tx.productVariant.findUniqueOrThrow({
            where: { id: item.variantId },
            include: {
              product: { include: { offers: true, productTypes: { include: { productType: true } } } },
            },
          });

          const resolvedBlank = await resolveBlankStockForSelection(tx, {
            categoryId: variant.product.categoryId,
            productTypeId: item.productTypeId || null,
            colourName: variant.colourName,
            size: variant.size,
            fallbackBlankStockId: variant.blankStockId,
          });
          const blankStockId = resolvedBlank?.id ?? null;

          if (shouldAdjustStock) {
            if (blankStockId) {
              const lockedRows = await tx.$queryRaw<
                Array<{ id: string; available_qty: number; is_active: boolean }>
              >`SELECT id, available_qty, is_active FROM blank_stock WHERE id = ${blankStockId} FOR UPDATE`;
              const blank = lockedRows[0];
              if (!blank || !blank.is_active || blank.available_qty < item.quantity) {
                throw Object.assign(
                  new Error(
                    `Insufficient blank stock for ${variant.product.name} (${variant.colourName}/${variant.size}).`
                  ),
                  { status: 409 }
                );
              }
              await tx.blankStock.update({
                where: { id: blankStockId },
                data: { availableQty: { decrement: item.quantity } },
              });
              blankMovementsToLog.push({
                blankStockId,
                quantity: item.quantity,
                label: `${variant.product.name} (${variant.colourName}/${variant.size})`,
              });
            } else if (variant.blankStockId) {
              throw Object.assign(
                new Error(
                  `Insufficient blank stock for ${variant.product.name} (${variant.colourName}/${variant.size}).`
                ),
                { status: 409 }
              );
            } else {
              const lockedRows = await tx.$queryRaw<
                Array<{ variant_id: string; available_qty: number }>
              >`SELECT variant_id, available_qty FROM inventory WHERE variant_id = ${item.variantId} FOR UPDATE`;
              const inv = lockedRows[0];
              if (!inv || inv.available_qty < item.quantity) {
                throw Object.assign(
                  new Error(
                    `Insufficient stock for ${variant.product.name} (${variant.colourName}/${variant.size}).`
                  ),
                  { status: 409 }
                );
              }
              await tx.inventory.update({
                where: { variantId: variant.id },
                data: { availableQty: { decrement: item.quantity } },
              });
              legacyMovementsToLog.push({ variantId: variant.id, quantity: item.quantity });
            }
          }

          const matchedType = item.productTypeId
            ? variant.product.productTypes.find((pt) => pt.productTypeId === item.productTypeId)
            : undefined;
          const pricing = resolveProductPrice(
            matchedType ? matchedType.priceNpr : variant.product.basePriceNpr,
            variant.priceOverrideNpr,
            variant.product.offers,
            variant.id
          );
          const lineTotalNpr = pricing.effectivePriceNpr * item.quantity;
          subtotalNpr += lineTotalNpr;

          orderItemsData.push({
            productId: variant.productId,
            variantId: variant.id,
            productNameSnapshot: variant.product.name,
            colourSnapshot: variant.colourName,
            sizeSnapshot: variant.size,
            productTypeId: matchedType?.productTypeId || null,
            productTypeName: matchedType?.productType.name || null,
            blankStockId,
            skuSnapshot: variant.sku,
            regularPriceSnapshot: pricing.regularPriceNpr,
            unitPriceSnapshot: pricing.effectivePriceNpr,
            quantity: item.quantity,
            lineTotalNpr,
          });
        }

        for (const item of customItems) {
          if (shouldAdjustStock && item.blankStockId) {
            const lockedRows = await tx.$queryRaw<
              Array<{ id: string; available_qty: number; is_active: boolean }>
            >`SELECT id, available_qty, is_active FROM blank_stock WHERE id = ${item.blankStockId} FOR UPDATE`;
            const blank = lockedRows[0];
            if (!blank || !blank.is_active || blank.available_qty < item.quantity) {
              throw Object.assign(
                new Error(
                  `Insufficient blank stock for custom item ${item.customName} (${item.colourName}/${item.size}).`
                ),
                { status: 409 }
              );
            }
            await tx.blankStock.update({
              where: { id: item.blankStockId },
              data: { availableQty: { decrement: item.quantity } },
            });
            blankMovementsToLog.push({
              blankStockId: item.blankStockId,
              quantity: item.quantity,
              label: `${item.customName} (${item.colourName}/${item.size})`,
            });
          }

          const lineTotalNpr = item.unitPriceNpr * item.quantity;
          subtotalNpr += lineTotalNpr;
          orderItemsData.push({
            productId: null,
            variantId: null,
            productNameSnapshot: item.customName,
            colourSnapshot: item.colourName,
            sizeSnapshot: item.size,
            productTypeId: null,
            productTypeName: item.productTypeName || null,
            blankStockId: item.blankStockId || null,
            skuSnapshot: 'CUSTOM',
            regularPriceSnapshot: item.unitPriceNpr,
            unitPriceSnapshot: item.unitPriceNpr,
            quantity: item.quantity,
            lineTotalNpr,
          });
        }

        const discountNpr = Math.min(input.discountNpr || 0, subtotalNpr);
        const deliveryFeeNpr =
          typeof input.deliveryFeeNpr === 'number'
            ? input.deliveryFeeNpr
            : existing.deliveryFeeNpr;
        const totalNpr = Math.max(0, subtotalNpr - discountNpr + deliveryFeeNpr);

        const resolvedDistrict = input.pathaoCityName || existing.district;
        const resolvedProvince =
          input.pathaoZoneName || input.pathaoCityName || existing.province;

        const order = await tx.order.update({
          where: { id: existing.id },
          data: {
            customerName: input.customerName,
            phone: input.phone,
            email: input.email || null,
            province: resolvedProvince,
            district: resolvedDistrict,
            municipality: input.address,
            deliveryNotes: input.deliveryNotes || null,
            pathaoCityId: input.pathaoCityId ?? null,
            pathaoCityName: input.pathaoCityName || null,
            pathaoZoneId: input.pathaoZoneId ?? null,
            pathaoZoneName: input.pathaoZoneName || null,
            pathaoAreaId: input.pathaoAreaId ?? null,
            pathaoAreaName: input.pathaoAreaName || null,
            subtotalNpr,
            discountNpr,
            deliveryFeeNpr,
            totalNpr,
            paymentMethod: input.paymentMethod,
            paymentStatus: input.paymentStatus,
            source: input.source,
            internalNotes: input.internalNotes || null,
            items: { create: orderItemsData },
            history: {
              create: {
                status: existing.status,
                note: 'Order details/items edited by admin',
                changedByAdminId: req.admin!.sub,
              },
            },
          },
          include: {
            items: true,
            history: {
              orderBy: { createdAt: 'asc' },
              include: { changedByAdmin: { select: { name: true, email: true } } },
            },
          },
        });

        for (const m of blankMovementsToLog) {
          await tx.blankStockMovement.create({
            data: {
              blankStockId: m.blankStockId,
              delta: -m.quantity,
              reason: 'manual_adjustment',
              note: `Order ${existing.orderNumber} edited — ${m.label}`,
              orderId: existing.id,
              adminUserId: req.admin!.sub,
            },
          });
        }
        for (const m of legacyMovementsToLog) {
          await tx.inventoryMovement.create({
            data: {
              variantId: m.variantId,
              delta: -m.quantity,
              reason: 'manual_adjustment',
              note: `Order ${existing.orderNumber} edited`,
              orderId: existing.id,
              adminUserId: req.admin!.sub,
            },
          });
        }

        return order;
      });

      res.json(updatedOrder);
    } catch (err) {
      next(err);
    }
  }
);

adminOperationsRouter.delete(
  '/orders/:id',
  requirePermission('orders:write'),
  async (req, res, next) => {
    try {
      await prisma.$transaction(async (tx) => {
        const order = await tx.order.findUniqueOrThrow({
          where: { id: req.params.id },
          include: { items: true },
        });
        if (!['cancelled', 'returned'].includes(order.status)) {
          for (const item of order.items) {
            const variant = item.variantId
              ? await tx.productVariant.findUnique({
                  where: { id: item.variantId },
                  select: { blankStockId: true },
                })
              : null;
            const restoreBlankId = item.blankStockId ?? variant?.blankStockId ?? null;
            if (restoreBlankId) {
              await tx.blankStock.update({
                where: { id: restoreBlankId },
                data: { availableQty: { increment: item.quantity } },
              });
            } else if (item.variantId) {
              await tx.inventory.updateMany({
                where: { variantId: item.variantId },
                data: { availableQty: { increment: item.quantity } },
              });
            }
          }
        }
        await tx.order.delete({ where: { id: order.id } });
      });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

adminOperationsRouter.patch(
  '/orders/:id/status',
  requirePermission('orders:write'),
  async (req, res, next) => {
    try {
      const {
        status,
        note,
        trackingUrl,
        dispatchToPathao,
        pathaoCityId,
        pathaoCityName,
        pathaoZoneId,
        pathaoZoneName,
        pathaoAreaId,
        pathaoAreaName,
        recipientName,
        recipientPhone,
        recipientAddress,
        specialInstruction,
        itemQuantity,
        itemWeight,
        itemDescription,
        amountToCollect,
        actualCostNpr,
        itemCosts,
      } = orderStatusUpdateSchema.parse(req.body);

      const existingOrder = await prisma.order.findUniqueOrThrow({
        where: { id: req.params.id },
        include: { items: true },
      });

      let pathaoResult: {
        consignmentId: string;
        orderStatus: string;
        deliveryFee: number;
      } | null = null;
      let resolvedTrackingUrl = trackingUrl?.trim() || null;

      if (status === 'shipped' && dispatchToPathao && !existingOrder.pathaoConsignmentId) {
        const cityId = pathaoCityId ?? existingOrder.pathaoCityId;
        const zoneId = pathaoZoneId ?? existingOrder.pathaoZoneId;
        const areaId = pathaoAreaId ?? existingOrder.pathaoAreaId;

        if (!cityId || !zoneId) {
          return res.status(400).json({
            error:
              'Pathao City and Zone are required to create a Pathao parcel order. Please select City and Zone before dispatching.',
          });
        }

        const totalQty = existingOrder.items.reduce((s, it) => s + it.quantity, 0);
        const itemDesc = existingOrder.items
          .map((it) => `${it.quantity}x ${it.productNameSnapshot} (${it.colourSnapshot}/${it.sizeSnapshot})`)
          .join(', ');
        const fullAddress = [
          existingOrder.streetTole,
          existingOrder.municipality,
          existingOrder.pathaoAreaName,
          existingOrder.pathaoZoneName,
          existingOrder.pathaoCityName || existingOrder.district,
        ]
          .filter(Boolean)
          .join(', ');

        const effectivePhone = recipientPhone?.trim() || existingOrder.phone;
        pathaoResult = await createPathaoOrder({
          orderNumber: existingOrder.orderNumber,
          customerName: recipientName?.trim() || existingOrder.customerName,
          phone: effectivePhone,
          address:
            recipientAddress?.trim() ||
            fullAddress ||
            `${existingOrder.district}, ${existingOrder.province}`,
          cityId,
          zoneId,
          areaId,
          specialInstruction:
            specialInstruction !== undefined
              ? specialInstruction
              : existingOrder.deliveryNotes,
          itemQuantity: itemQuantity ?? totalQty,
          itemWeight: itemWeight || '0.5',
          itemDescription: itemDescription?.trim() || itemDesc,
          amountToCollect:
            amountToCollect !== undefined
              ? amountToCollect
              : existingOrder.paymentMethod === 'COD'
              ? existingOrder.totalNpr
              : 0,
        });

        resolvedTrackingUrl =
          resolvedTrackingUrl ||
          `https://parcel.pathao.com/tracking?consignment_id=${encodeURIComponent(
            pathaoResult.consignmentId
          )}&phone=${encodeURIComponent(effectivePhone)}`;
      }

      const updated = await prisma.$transaction(async (tx) => {
        const order = await tx.order.findUniqueOrThrow({
          where: { id: req.params.id },
          include: { items: true },
        });

        const isRestockTransition =
          ['cancelled', 'returned'].includes(status) &&
          !['cancelled', 'returned'].includes(order.status);

        if (isRestockTransition) {
          for (const item of order.items) {
            const variant = item.variantId
              ? await tx.productVariant.findUnique({
                  where: { id: item.variantId },
                  select: { blankStockId: true },
                })
              : null;
            const restoreBlankId = item.blankStockId ?? variant?.blankStockId ?? null;
            if (restoreBlankId) {
              await tx.blankStock.update({
                where: { id: restoreBlankId },
                data: { availableQty: { increment: item.quantity } },
              });
              await tx.blankStockMovement.create({
                data: {
                  blankStockId: restoreBlankId,
                  delta: item.quantity,
                  reason: status === 'cancelled' ? 'order_cancelled' : 'delivery_failed',
                  note: `Order ${order.orderNumber}: ${note || status}`,
                  orderId: order.id,
                  adminUserId: req.admin?.sub,
                },
              });
            } else if (item.variantId) {
              await tx.inventory.updateMany({
                where: { variantId: item.variantId },
                data: { availableQty: { increment: item.quantity } },
              });
              await tx.inventoryMovement.create({
                data: {
                  variantId: item.variantId,
                  delta: item.quantity,
                  reason: status === 'cancelled' ? 'order_cancelled' : 'delivery_failed',
                  note: `Order ${order.orderNumber}: ${note || status}`,
                  orderId: order.id,
                  adminUserId: req.admin?.sub,
                },
              });
            }
          }
        }

        let computedOrderCost = actualCostNpr;
        if (Array.isArray(itemCosts) && itemCosts.length > 0) {
          for (const ic of itemCosts) {
            await tx.orderItem.updateMany({
              where: { id: ic.orderItemId, orderId: order.id },
              data: { actualCostNpr: ic.actualCostNpr },
            });
          }
          if (computedOrderCost === undefined) {
            const refreshedItems = await tx.orderItem.findMany({
              where: { orderId: order.id },
              select: { actualCostNpr: true },
            });
            const hasAny = refreshedItems.some((it) => it.actualCostNpr !== null);
            computedOrderCost = hasAny
              ? refreshedItems.reduce((sum, it) => sum + (it.actualCostNpr ?? 0), 0)
              : null;
          }
        }

        const nextOrder = await tx.order.update({
          where: { id: order.id },
          data: {
            status,
            ...(computedOrderCost !== undefined ? { actualCostNpr: computedOrderCost } : {}),
            ...(resolvedTrackingUrl !== null ? { trackingUrl: resolvedTrackingUrl } : {}),
            ...(pathaoCityId ? { pathaoCityId } : {}),
            ...(pathaoCityName ? { pathaoCityName } : {}),
            ...(pathaoZoneId ? { pathaoZoneId } : {}),
            ...(pathaoZoneName ? { pathaoZoneName } : {}),
            ...(pathaoAreaId ? { pathaoAreaId } : {}),
            ...(pathaoAreaName ? { pathaoAreaName } : {}),
            ...(pathaoResult
              ? {
                  pathaoConsignmentId: pathaoResult.consignmentId,
                  pathaoOrderStatus: pathaoResult.orderStatus,
                  pathaoDeliveryFee: pathaoResult.deliveryFee,
                }
              : {}),
          },
        });

        await tx.orderStatusHistory.create({
          data: {
            orderId: order.id,
            status,
            note:
              note ||
              (pathaoResult
                ? `Dispatched via Pathao (Consignment: ${pathaoResult.consignmentId})`
                : resolvedTrackingUrl
                ? 'Pathao delivery tracking link added'
                : null),
            changedByAdminId: req.admin?.sub,
          },
        });

        return nextOrder;
      });

      res.json(updated);
    } catch (err) {
      next(err);
    }
  }
);

adminOperationsRouter.patch(
  '/orders/:id/notes',
  requirePermission('orders:write'),
  async (req, res, next) => {
    try {
      const { internalNotes } = req.body as { internalNotes: string };
      const order = await prisma.order.update({
        where: { id: req.params.id },
        data: { internalNotes },
      });
      res.json(order);
    } catch (err) {
      next(err);
    }
  }
);

adminOperationsRouter.delete(
  '/orders/:id',
  requirePermission('orders:write'),
  async (req, res, next) => {
    try {
      await prisma.$transaction(async (tx) => {
        const order = await tx.order.findUniqueOrThrow({
          where: { id: req.params.id },
          include: { items: true },
        });
        if (!['cancelled', 'returned'].includes(order.status)) {
          for (const item of order.items) {
            const variant = item.variantId
              ? await tx.productVariant.findUnique({
                  where: { id: item.variantId },
                  select: { blankStockId: true },
                })
              : null;
            const restoreBlankId = item.blankStockId ?? variant?.blankStockId ?? null;
            if (restoreBlankId) {
              await tx.blankStock.update({
                where: { id: restoreBlankId },
                data: { availableQty: { increment: item.quantity } },
              });
            } else if (item.variantId) {
              await tx.inventory.updateMany({
                where: { variantId: item.variantId },
                data: { availableQty: { increment: item.quantity } },
              });
            }
          }
        }
        await tx.order.delete({ where: { id: order.id } });
      });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

// Offers & Coupons
adminOperationsRouter.get('/offers', requirePermission('offers:read'), async (_req, res, next) => {
  try {
    const offers = await prisma.productOffer.findMany({
      include: { product: { select: { name: true, basePriceNpr: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json(offers);
  } catch (err) {
    next(err);
  }
});

adminOperationsRouter.post('/offers', requirePermission('offers:write'), async (req, res, next) => {
  try {
    const offer = await prisma.productOffer.create({ data: req.body });
    res.status(201).json(offer);
  } catch (err) {
    next(err);
  }
});

adminOperationsRouter.patch('/offers/:id', requirePermission('offers:write'), async (req, res, next) => {
  try {
    const offer = await prisma.productOffer.update({
      where: { id: req.params.id },
      data: req.body,
    });
    res.json(offer);
  } catch (err) {
    next(err);
  }
});

adminOperationsRouter.delete('/offers/:id', requirePermission('offers:write'), async (req, res, next) => {
  try {
    await prisma.productOffer.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

adminOperationsRouter.get('/coupons', requirePermission('coupons:read'), async (_req, res, next) => {
  try {
    const coupons = await prisma.coupon.findMany({ orderBy: { createdAt: 'desc' } });
    res.json(coupons);
  } catch (err) {
    next(err);
  }
});

adminOperationsRouter.post('/coupons', requirePermission('coupons:write'), async (req, res, next) => {
  try {
    const coupon = await prisma.coupon.create({
      data: { ...req.body, code: String(req.body.code).trim().toUpperCase() },
    });
    res.status(201).json(coupon);
  } catch (err) {
    next(err);
  }
});

adminOperationsRouter.patch('/coupons/:id', requirePermission('coupons:write'), async (req, res, next) => {
  try {
    const coupon = await prisma.coupon.update({
      where: { id: req.params.id },
      data: req.body,
    });
    res.json(coupon);
  } catch (err) {
    next(err);
  }
});

adminOperationsRouter.delete('/coupons/:id', requirePermission('coupons:write'), async (req, res, next) => {
  try {
    await prisma.coupon.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Banners & Homepage Sections
adminOperationsRouter.get('/banners', requirePermission('banners:read'), async (_req, res, next) => {
  try {
    const banners = await prisma.banner.findMany({ orderBy: { displayOrder: 'asc' } });
    res.json(banners);
  } catch (err) {
    next(err);
  }
});

adminOperationsRouter.post('/banners', requirePermission('banners:write'), async (req, res, next) => {
  try {
    const banner = await prisma.banner.create({ data: req.body });
    res.status(201).json(banner);
  } catch (err) {
    next(err);
  }
});

adminOperationsRouter.patch('/banners/:id', requirePermission('banners:write'), async (req, res, next) => {
  try {
    const banner = await prisma.banner.update({
      where: { id: req.params.id },
      data: req.body,
    });
    res.json(banner);
  } catch (err) {
    next(err);
  }
});

adminOperationsRouter.delete('/banners/:id', requirePermission('banners:write'), async (req, res, next) => {
  try {
    await prisma.banner.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

adminOperationsRouter.get('/sections', requirePermission('sections:read'), async (_req, res, next) => {
  try {
    const sections = await prisma.homepageSection.findMany({ orderBy: { displayOrder: 'asc' } });
    res.json(sections);
  } catch (err) {
    next(err);
  }
});

adminOperationsRouter.patch('/sections/:id', requirePermission('sections:write'), async (req, res, next) => {
  try {
    const section = await prisma.homepageSection.update({
      where: { id: req.params.id },
      data: req.body,
    });
    res.json(section);
  } catch (err) {
    next(err);
  }
});

adminOperationsRouter.delete('/sections/:id', requirePermission('sections:write'), async (req, res, next) => {
  try {
    await prisma.homepageSection.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Instagram, Shipping, Customers, Pages, Settings
adminOperationsRouter.get('/instagram', requirePermission('instagram:read'), async (_req, res, next) => {
  try {
    res.json(await prisma.instagramPost.findMany({ orderBy: { displayOrder: 'asc' } }));
  } catch (err) {
    next(err);
  }
});

adminOperationsRouter.post('/instagram', requirePermission('instagram:write'), async (req, res, next) => {
  try {
    res.status(201).json(await prisma.instagramPost.create({ data: req.body }));
  } catch (err) {
    next(err);
  }
});

adminOperationsRouter.delete('/instagram/:id', requirePermission('instagram:write'), async (req, res, next) => {
  try {
    await prisma.instagramPost.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Customer Reviews
adminOperationsRouter.get('/reviews', requirePermission('sections:read'), async (_req, res, next) => {
  try {
    res.json(
      await prisma.customerReview.findMany({
        include: { product: { select: { id: true, name: true, slug: true } } },
        orderBy: [{ displayOrder: 'asc' }, { createdAt: 'desc' }],
      })
    );
  } catch (err) {
    next(err);
  }
});

adminOperationsRouter.post('/reviews', requirePermission('sections:write'), async (req, res, next) => {
  try {
    const data = req.body;
    res.status(201).json(
      await prisma.customerReview.create({
        data: {
          ...data,
          rating: data.rating ? Number(data.rating) : 5,
          displayOrder: data.displayOrder ? Number(data.displayOrder) : 0,
        },
      })
    );
  } catch (err) {
    next(err);
  }
});

adminOperationsRouter.patch('/reviews/:id', requirePermission('sections:write'), async (req, res, next) => {
  try {
    const data = req.body;
    res.json(
      await prisma.customerReview.update({
        where: { id: req.params.id },
        data: {
          ...data,
          ...(data.rating !== undefined ? { rating: Number(data.rating) } : {}),
          ...(data.displayOrder !== undefined ? { displayOrder: Number(data.displayOrder) } : {}),
        },
      })
    );
  } catch (err) {
    next(err);
  }
});

adminOperationsRouter.delete('/reviews/:id', requirePermission('sections:write'), async (req, res, next) => {
  try {
    await prisma.customerReview.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

const DELETED_PHONE_PREFIX = 'deleted:';

adminOperationsRouter.get('/customers', requirePermission('customers:read'), async (_req, res, next) => {
  try {
    // Explicit select: never return passwordHash (audit F-06).
    const customers = await prisma.customer.findMany({
      where: { NOT: { phone: { startsWith: DELETED_PHONE_PREFIX } } },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        fullName: true,
        phone: true,
        email: true,
        createdAt: true,
        updatedAt: true,
        passwordHash: false,
        _count: { select: { orders: true } },
      },
    });
    res.json(customers);
  } catch (err) {
    next(err);
  }
});

adminOperationsRouter.get('/shipping-rules', requirePermission('*'), async (_req, res, next) => {
  try {
    res.json(await prisma.shippingRule.findMany());
  } catch (err) {
    next(err);
  }
});

adminOperationsRouter.post('/shipping-rules', requirePermission('*'), async (req, res, next) => {
  try {
    res.status(201).json(await prisma.shippingRule.create({ data: req.body }));
  } catch (err) {
    next(err);
  }
});

adminOperationsRouter.delete('/shipping-rules/:id', requirePermission('*'), async (req, res, next) => {
  try {
    await prisma.shippingRule.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Anonymises rather than deletes, so order records and stats stay intact (audit F-08).
adminOperationsRouter.delete('/customers/:id', requirePermission('customers:write'), async (req, res, next) => {
  try {
    const id = req.params.id;
    await prisma.$transaction(async (tx) => {
      await tx.customer.findUniqueOrThrow({ where: { id }, select: { id: true } });
      await tx.cart.updateMany({ where: { customerId: id }, data: { customerId: null } });
      await tx.wishlistItem.deleteMany({ where: { customerId: id } });
      await tx.customer.update({
        where: { id },
        data: {
          fullName: 'Deleted customer',
          phone: `${DELETED_PHONE_PREFIX}${id}`,
          email: null,
          passwordHash: null,
          savedAddressesJson: [],
        },
      });
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

adminOperationsRouter.get('/pages', requirePermission('pages:read'), async (_req, res, next) => {
  try {
    res.json(await prisma.contentPage.findMany({ orderBy: { updatedAt: 'desc' } }));
  } catch (err) {
    next(err);
  }
});

adminOperationsRouter.post('/pages', requirePermission('pages:write'), async (req, res, next) => {
  try {
    res.status(201).json(await prisma.contentPage.create({ data: req.body }));
  } catch (err) {
    next(err);
  }
});

adminOperationsRouter.patch('/pages/:id', requirePermission('pages:write'), async (req, res, next) => {
  try {
    res.json(
      await prisma.contentPage.update({
        where: { id: req.params.id },
        data: req.body,
      })
    );
  } catch (err) {
    next(err);
  }
});

adminOperationsRouter.delete('/pages/:id', requirePermission('pages:write'), async (req, res, next) => {
  try {
    await prisma.contentPage.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

const PROTECTED_SETTING_KEYS = ['pathao_config', 'pathao_token'];

adminOperationsRouter.get('/settings', requirePermission('*'), async (_req, res, next) => {
  try {
    // Pathao credentials/tokens are managed only through /pathao/config (masked).
    res.json(
      await prisma.siteSetting.findMany({ where: { key: { notIn: PROTECTED_SETTING_KEYS } } })
    );
  } catch (err) {
    next(err);
  }
});

adminOperationsRouter.put('/settings/:key', requirePermission('*'), async (req, res, next) => {
  try {
    if (PROTECTED_SETTING_KEYS.includes(req.params.key)) {
      return res.status(400).json({ error: 'This setting cannot be changed here.' });
    }
    const setting = await prisma.siteSetting.upsert({
      where: { key: req.params.key },
      update: { valueJson: req.body.valueJson },
      create: { key: req.params.key, valueJson: req.body.valueJson },
    });
    res.json(setting);
  } catch (err) {
    next(err);
  }
});

// Pathao Courier Merchant API Config & Store Discovery
adminOperationsRouter.get('/pathao/config', requirePermission('*'), async (_req, res, next) => {
  try {
    const config = await getPathaoConfig();
    // Secrets are never sent to the browser (audit F-04).
    res.json(maskPathaoConfig(config));
  } catch (err) {
    next(err);
  }
});

adminOperationsRouter.put('/pathao/config', requirePermission('*'), async (req, res, next) => {
  try {
    const saved = await savePathaoConfig(req.body || {});
    res.json(maskPathaoConfig(saved));
  } catch (err) {
    next(err);
  }
});

adminOperationsRouter.post('/pathao/test', requirePermission('*'), async (_req, res, next) => {
  try {
    const { config } = await getPathaoAccessToken(true);
    const stores = await fetchPathaoStores();
    res.json({
      ok: true,
      environment: config.environment,
      baseUrl: config.baseUrl,
      stores,
    });
  } catch (err) {
    next(err);
  }
});

adminOperationsRouter.post('/pathao/stores', requirePermission('*'), async (req, res, next) => {
  try {
    const {
      name,
      contactName,
      contactNumber,
      secondaryContact,
      otpNumber,
      address,
      cityId,
      zoneId,
      areaId,
    } = req.body as {
      name: string;
      contactName: string;
      contactNumber: string;
      secondaryContact?: string;
      otpNumber?: string;
      address: string;
      cityId: number;
      zoneId: number;
      areaId: number;
    };

    if (!name || !contactName || !contactNumber || !address || !cityId || !zoneId || !areaId) {
      return res.status(400).json({
        error: 'Store name, contact name, contact number, address (15-120 chars), city, zone, and area are required.',
      });
    }

    const result = await createPathaoStore({
      name,
      contactName,
      contactNumber,
      secondaryContact,
      otpNumber,
      address,
      cityId: Number(cityId),
      zoneId: Number(zoneId),
      areaId: Number(areaId),
    });

    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import rateLimit from 'express-rate-limit';
import {
  checkoutSchema,
  trackOrderSchema,
  ORDER_STATUS_LABELS,
  OrderStatus,
} from '@matina/shared';
import { prisma } from '../lib/prisma';
import { sendOrderConfirmation } from '../lib/emails';
import { resolveBlankStockForSelection, resolveVariantStock } from '../lib/blank-stock';
import { requireCustomerAuth } from '../middleware/customerAuth';
import { resolveDeliveryLocation } from '../lib/delivery-location';
import { isApiUrlUnder } from '../lib/env';
import { imageUpload, storeImageAsWebp } from '../lib/uploads';
import {
  PAYMENT_PROOF_DIR,
  PAYMENT_PROOF_PATH,
  paymentProofFileName,
  paymentProofUrl,
} from './payment-proofs';
import {
  calculateDeliveryFee,
  resolveProductPrice,
  validateAndComputeCoupon,
} from '../lib/pricing';

export const cartCheckoutRouter = Router();

const trackLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: { error: 'Too many tracking attempts. Please try again later.' },
});

const proofUpload = imageUpload(5 * 1024 * 1024);

cartCheckoutRouter.post(
  '/checkout/upload-proof',
  requireCustomerAuth,
  proofUpload.single('file'),
  async (req, res, next) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No payment screenshot provided' });
      }
      const uuidName = await storeImageAsWebp({
        buffer: req.file.buffer,
        allowed: ['jpeg', 'png', 'webp'],
        dir: PAYMENT_PROOF_DIR,
        maxWidth: 2000,
      });
      // Prefix with the uploader's id so only they (or staff) can fetch it.
      const fileName = paymentProofFileName(req.customer!.sub, uuidName);
      fs.renameSync(path.join(PAYMENT_PROOF_DIR, uuidName), path.join(PAYMENT_PROOF_DIR, fileName));
      res.status(201).json({ url: paymentProofUrl(fileName) });
    } catch (err) {
      next(err);
    }
  }
);

function getOrCreateSessionToken(req: Request, res: Response): string {
  const existing =
    req.cookies?.matina_cart_sid ||
    (req.headers['x-cart-session'] as string | undefined);
  if (existing && existing.length >= 16) {
    return existing;
  }
  const token = crypto.randomBytes(24).toString('hex');
  res.cookie('matina_cart_sid', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });
  return token;
}

async function buildCartResponse(sessionToken: string) {
  const cart = await prisma.cart.findUnique({
    where: { sessionToken },
    include: {
      items: {
        include: {
          variant: {
            include: {
              blankStock: true,
              inventory: true,
              product: {
                include: {
                  images: { orderBy: { displayOrder: 'asc' }, take: 1 },
                  offers: true,
                  productTypes: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!cart) {
    return { sessionToken, items: [], subtotalNpr: 0, itemCount: 0, hasOfferItems: false };
  }

  let subtotalNpr = 0;
  let itemCount = 0;
  let hasOfferItems = false;

  const items = await Promise.all(
    cart.items.map(async (item) => {
      const v = item.variant;
      const p = v.product;
      const matchedType = item.productTypeId
        ? p.productTypes.find((pt) => pt.productTypeId === item.productTypeId)
        : undefined;
      const pricing = resolveProductPrice(
        matchedType ? matchedType.priceNpr : p.basePriceNpr,
        v.priceOverrideNpr,
        p.offers,
        v.id
      );
      const resolvedBlank = await resolveBlankStockForSelection(prisma, {
        categoryId: p.categoryId,
        productTypeId: item.productTypeId,
        colourName: v.colourName,
        size: v.size,
        fallbackBlankStockId: v.blankStockId,
      });
      const availableQty = resolvedBlank
        ? resolvedBlank.availableQty
        : v.blankStockId
        ? 0
        : resolveVariantStock(v).availableQty;
      const lineTotalNpr = pricing.effectivePriceNpr * item.quantity;

      subtotalNpr += lineTotalNpr;
      itemCount += item.quantity;
      if (pricing.hasActiveOffer) hasOfferItems = true;

      return {
        id: item.id,
        variantId: v.id,
        productId: p.id,
        productName: p.name,
        productSlug: p.slug,
        imageUrl: p.images[0]?.url ?? null,
        colourName: v.colourName,
        colourHex: v.colourHex,
        size: v.size,
        productTypeId: item.productTypeId ?? null,
        productTypeName: item.productTypeName ?? null,
        sku: v.sku,
        quantity: item.quantity,
        availableQty,
        inStock: availableQty >= item.quantity,
        ...pricing,
        lineTotalNpr,
      };
    })
  );

  return { sessionToken, items, subtotalNpr, itemCount, hasOfferItems };
}

cartCheckoutRouter.get('/cart', async (req, res, next) => {
  try {
    const token = getOrCreateSessionToken(req, res);
    const cart = await buildCartResponse(token);
    res.json(cart);
  } catch (err) {
    next(err);
  }
});

cartCheckoutRouter.post('/cart/items', async (req, res, next) => {
  try {
    const token = getOrCreateSessionToken(req, res);
    const { variantId, quantity = 1, productTypeId } = req.body as {
      variantId?: string;
      quantity?: number;
      productTypeId?: string;
    };

    if (!variantId || quantity < 1) {
      return res.status(400).json({ error: 'Valid variantId and quantity required' });
    }

    const variant = await prisma.productVariant.findUnique({
      where: { id: variantId },
      include: {
        blankStock: true,
        inventory: true,
        product: {
          include: {
            productTypes: { include: { productType: true } },
          },
        },
      },
    });

    if (!variant || !variant.isActive || variant.product.status !== 'published') {
      return res.status(404).json({ error: 'Product variant not available' });
    }

    let resolvedTypeId: string | null = null;
    let resolvedTypeName: string | null = null;
    if (productTypeId) {
      const matched = variant.product.productTypes.find(
        (pt) => pt.productTypeId === productTypeId && pt.productType.isActive
      );
      if (matched) {
        resolvedTypeId = matched.productTypeId;
        resolvedTypeName = matched.productType.name;
      }
    }

    const resolvedBlank = await resolveBlankStockForSelection(prisma, {
      categoryId: variant.product.categoryId,
      productTypeId: resolvedTypeId,
      colourName: variant.colourName,
      size: variant.size,
      fallbackBlankStockId: variant.blankStockId,
    });
    const available = resolvedBlank
      ? resolvedBlank.availableQty
      : variant.blankStockId
      ? 0
      : resolveVariantStock(variant).availableQty;
    const cart = await prisma.cart.upsert({
      where: { sessionToken: token },
      update: {},
      create: { sessionToken: token },
    });

    const existingItem = await prisma.cartItem.findUnique({
      where: { cartId_variantId: { cartId: cart.id, variantId } },
    });

    const targetQty = (existingItem?.quantity ?? 0) + quantity;
    if (resolvedBlank) {
      const siblingItems = await prisma.cartItem.findMany({
        where: {
          cartId: cart.id,
          variantId: { not: variantId },
          variant: {
            colourName: variant.colourName,
            size: variant.size,
            product: { categoryId: variant.product.categoryId },
          },
          ...(resolvedTypeId ? { productTypeId: resolvedTypeId } : {}),
        },
        select: { quantity: true },
      });
      const otherQty = siblingItems.reduce((sum, i) => sum + i.quantity, 0);
      if (targetQty + otherQty > available) {
        return res.status(400).json({
          error: `Only ${available} blank unit(s) available in stock for ${variant.colourName} / ${variant.size}`,
        });
      }
    } else if (targetQty > available) {
      return res.status(400).json({
        error: `Only ${available} unit(s) available in stock for ${variant.colourName} / ${variant.size}`,
      });
    }

    await prisma.cartItem.upsert({
      where: { cartId_variantId: { cartId: cart.id, variantId } },
      update: {
        quantity: targetQty,
        ...(resolvedTypeId
          ? { productTypeId: resolvedTypeId, productTypeName: resolvedTypeName }
          : {}),
      },
      create: {
        cartId: cart.id,
        variantId,
        quantity,
        productTypeId: resolvedTypeId,
        productTypeName: resolvedTypeName,
      },
    });

    const updated = await buildCartResponse(token);
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

cartCheckoutRouter.patch('/cart/items/:id', async (req, res, next) => {
  try {
    const token = getOrCreateSessionToken(req, res);
    const { quantity } = req.body as { quantity?: number };
    if (typeof quantity !== 'number' || quantity < 0) {
      return res.status(400).json({ error: 'Invalid quantity' });
    }

    const item = await prisma.cartItem.findUnique({
      where: { id: req.params.id },
      include: {
        cart: true,
        variant: {
          include: {
            blankStock: true,
            inventory: true,
            product: { select: { categoryId: true } },
          },
        },
      },
    });

    if (!item || item.cart.sessionToken !== token) {
      return res.status(404).json({ error: 'Cart item not found' });
    }

    if (quantity === 0) {
      await prisma.cartItem.delete({ where: { id: item.id } });
    } else {
      const resolvedBlank = await resolveBlankStockForSelection(prisma, {
        categoryId: item.variant.product.categoryId,
        productTypeId: item.productTypeId,
        colourName: item.variant.colourName,
        size: item.variant.size,
        fallbackBlankStockId: item.variant.blankStockId,
      });
      const available = resolvedBlank
        ? resolvedBlank.availableQty
        : item.variant.blankStockId
        ? 0
        : resolveVariantStock(item.variant).availableQty;
      if (resolvedBlank) {
        const siblingItems = await prisma.cartItem.findMany({
          where: {
            cartId: item.cartId,
            variantId: { not: item.variantId },
            variant: {
              colourName: item.variant.colourName,
              size: item.variant.size,
              product: { categoryId: item.variant.product.categoryId },
            },
            ...(item.productTypeId ? { productTypeId: item.productTypeId } : {}),
          },
          select: { quantity: true },
        });
        const otherQty = siblingItems.reduce((sum, i) => sum + i.quantity, 0);
        if (quantity + otherQty > available) {
          return res.status(400).json({
            error: `Only ${available} blank unit(s) available in stock`,
          });
        }
      } else if (quantity > available) {
        return res.status(400).json({
          error: `Only ${available} unit(s) available in stock`,
        });
      }
      await prisma.cartItem.update({
        where: { id: item.id },
        data: { quantity },
      });
    }

    const updated = await buildCartResponse(token);
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

cartCheckoutRouter.delete('/cart/items/:id', async (req, res, next) => {
  try {
    const token = getOrCreateSessionToken(req, res);
    const item = await prisma.cartItem.findUnique({
      where: { id: req.params.id },
      include: { cart: true },
    });
    if (item && item.cart.sessionToken === token) {
      await prisma.cartItem.delete({ where: { id: item.id } });
    }
    const updated = await buildCartResponse(token);
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

cartCheckoutRouter.post('/checkout/validate-coupon', async (req, res, next) => {
  try {
    const token = getOrCreateSessionToken(req, res);
    const { code } = req.body as { code?: string };
    const cart = await buildCartResponse(token);
    if (cart.items.length === 0) {
      return res.status(400).json({ error: 'Your cart is empty' });
    }
    const result = await validateAndComputeCoupon(
      code ?? '',
      cart.subtotalNpr,
      cart.hasOfferItems
    );
    if (!result.valid) {
      return res.status(400).json({ error: result.message });
    }
    res.json(result);
  } catch (err) {
    next(err);
  }
});

cartCheckoutRouter.post('/checkout/delivery-fee', async (req, res, next) => {
  try {
    const token = getOrCreateSessionToken(req, res);
    const { pathaoCityId } = req.body as { pathaoCityId?: number };
    const location = await resolveDeliveryLocation(Number(pathaoCityId) || null);
    const cart = await buildCartResponse(token);
    const deliveryFeeNpr = await calculateDeliveryFee(
      location?.province ?? 'Outside Valley',
      location?.district ?? '',
      cart.subtotalNpr
    );
    res.json({ deliveryFeeNpr, codAvailable: Boolean(location?.isValley) });
  } catch (err) {
    next(err);
  }
});

// Per-customer order rate limit (audit F-09).
const orderLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  keyGenerator: (req) => `customer:${req.customer?.sub ?? req.ip}`,
  message: { error: 'Too many orders in a short time. Please try again later.' },
});
const MAX_OPEN_COD_ORDERS = 3;

cartCheckoutRouter.post('/orders', requireCustomerAuth, orderLimiter, async (req, res, next) => {
  try {
    const token = getOrCreateSessionToken(req, res);
    const input = checkoutSchema.parse(req.body);
    const authCustomerId = req.customer!.sub;

    const proofUrl = input.paymentProofUrl?.trim() || null;
    if (proofUrl && !isApiUrlUnder(proofUrl, `${PAYMENT_PROOF_PATH}${authCustomerId}_`)) {
      return res.status(400).json({ error: 'Invalid payment proof. Please upload the screenshot again.' });
    }

    // Idempotency check to prevent duplicate order on repeated clicks. Scoped to this
    // customer so a guessed key never returns someone else's order (audit F-09).
    const existingOrder = await prisma.order.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      include: { items: true, history: true },
    });
    if (existingOrder) {
      if (existingOrder.customerId !== authCustomerId) {
        return res.status(409).json({ error: 'Please refresh the page and try again.' });
      }
      return res.status(200).json(existingOrder);
    }

    // Fee and COD eligibility come from the verified Pathao city (audit F-09).
    const location = await resolveDeliveryLocation(input.pathaoCityId);
    if (!location) {
      return res.status(400).json({ error: 'Please select a valid delivery city.' });
    }
    const resolvedDistrict = location.district;
    const resolvedProvince = location.province;

    if (input.paymentMethod === 'COD') {
      if (!location.isValley) {
        return res.status(400).json({
          error: 'Cash on Delivery (COD) is only available within Kathmandu Valley.',
        });
      }
      const openCodOrders = await prisma.order.count({
        where: {
          customerId: authCustomerId,
          paymentMethod: 'COD',
          status: { in: ['confirmed', 'processing', 'packed', 'shipped'] },
        },
      });
      if (openCodOrders >= MAX_OPEN_COD_ORDERS) {
        return res.status(400).json({
          error: 'You already have several Cash on Delivery orders in progress. Please pay online or wait until they are delivered.',
        });
      }
    }

    const cart = await prisma.cart.findUnique({
      where: { sessionToken: token },
      include: { items: true },
    });
    if (!cart || cart.items.length === 0) {
      return res.status(400).json({ error: 'Your shopping cart is empty' });
    }

    const createdOrder = await prisma.$transaction(async (tx) => {
      let subtotalNpr = 0;
      let hasOfferItems = false;

      const orderItemsData: Array<{
        productId: string;
        variantId: string;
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
        variantId: string;
        quantity: number;
        label: string;
      }> = [];
      const legacyMovementsToLog: Array<{ variantId: string; quantity: number }> = [];

      // Lock stock rows in deterministic order to avoid deadlocks
      const sortedCartItems = [...cart.items].sort((a, b) =>
        a.variantId.localeCompare(b.variantId)
      );

      for (const cartItem of sortedCartItems) {
        const variant = await tx.productVariant.findUniqueOrThrow({
          where: { id: cartItem.variantId },
          include: {
            product: { include: { offers: true, productTypes: true } },
          },
        });

        const resolvedBlank = await resolveBlankStockForSelection(tx, {
          categoryId: variant.product.categoryId,
          productTypeId: cartItem.productTypeId,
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
          if (!blank || !blank.is_active || blank.available_qty < cartItem.quantity) {
            throw Object.assign(
              new Error('Insufficient blank stock for one or more items in your cart. Please review your cart.'),
              { status: 409 }
            );
          }
          await tx.blankStock.update({
            where: { id: blankStockId },
            data: { availableQty: { decrement: cartItem.quantity } },
          });
          blankMovementsToLog.push({
            blankStockId,
            variantId: variant.id,
            quantity: cartItem.quantity,
            label: `${variant.product.name} (${variant.colourName}/${variant.size})`,
          });
        } else if (variant.blankStockId) {
          throw Object.assign(
            new Error('Insufficient blank stock for one or more items in your cart. Please review your cart.'),
            { status: 409 }
          );
        } else {
          const lockedRows = await tx.$queryRaw<
            Array<{ variant_id: string; available_qty: number }>
          >`SELECT variant_id, available_qty FROM inventory WHERE variant_id = ${cartItem.variantId} FOR UPDATE`;

          const inv = lockedRows[0];
          if (!inv || inv.available_qty < cartItem.quantity) {
            throw Object.assign(
              new Error('Insufficient stock for one or more items in your cart. Please review your cart.'),
              { status: 409 }
            );
          }
          await tx.inventory.update({
            where: { variantId: variant.id },
            data: { availableQty: { decrement: cartItem.quantity } },
          });
          legacyMovementsToLog.push({ variantId: variant.id, quantity: cartItem.quantity });
        }

        const matchedType = cartItem.productTypeId
          ? variant.product.productTypes.find(
              (pt) => pt.productTypeId === cartItem.productTypeId
            )
          : undefined;
        const pricing = resolveProductPrice(
          matchedType ? matchedType.priceNpr : variant.product.basePriceNpr,
          variant.priceOverrideNpr,
          variant.product.offers,
          variant.id
        );

        if (pricing.hasActiveOffer) hasOfferItems = true;
        const lineTotalNpr = pricing.effectivePriceNpr * cartItem.quantity;
        subtotalNpr += lineTotalNpr;

        await tx.product.update({
          where: { id: variant.productId },
          data: { salesCount: { increment: cartItem.quantity } },
        });

        orderItemsData.push({
          productId: variant.productId,
          variantId: variant.id,
          productNameSnapshot: variant.product.name,
          colourSnapshot: variant.colourName,
          sizeSnapshot: variant.size,
          productTypeId: cartItem.productTypeId || null,
          productTypeName: cartItem.productTypeName || null,
          blankStockId,
          skuSnapshot: variant.sku,
          regularPriceSnapshot: pricing.regularPriceNpr,
          unitPriceSnapshot: pricing.effectivePriceNpr,
          quantity: cartItem.quantity,
          lineTotalNpr,
        });
      }

      // Coupon validation & discount
      let discountNpr = 0;
      let appliedCouponCode: string | null = null;
      if (input.couponCode) {
        // Lock the coupon row so concurrent orders cannot exceed maxUses (audit F-09).
        const locked = await tx.$queryRaw<
          Array<{ code: string; used_count: number; max_uses: number | null }>
        >`SELECT code, used_count, max_uses FROM coupons WHERE code = ${input.couponCode.trim().toUpperCase()} FOR UPDATE`;
        const couponRow = locked[0];
        if (couponRow && couponRow.max_uses !== null && couponRow.used_count >= couponRow.max_uses) {
          throw Object.assign(new Error('This coupon has reached its usage limit'), { status: 400 });
        }
        const couponRes = await validateAndComputeCoupon(
          input.couponCode,
          subtotalNpr,
          hasOfferItems
        );
        if (!couponRes.valid) {
          throw Object.assign(new Error(couponRes.message), { status: 400 });
        }
        discountNpr = couponRes.discountNpr;
        appliedCouponCode = couponRes.code;

        await tx.coupon.update({
          where: { code: appliedCouponCode },
          data: { usedCount: { increment: 1 } },
        });
      }

      const deliveryFeeNpr = await calculateDeliveryFee(
        resolvedProvince,
        resolvedDistrict,
        subtotalNpr - discountNpr
      );
      const totalNpr = Math.max(0, subtotalNpr - discountNpr + deliveryFeeNpr);

      const orderNumber = `MTN-${new Date().getFullYear()}-${Math.floor(
        100000 + Math.random() * 900000
      )}`;

      // SECURITY (F-01): the order always belongs to the signed-in customer. The typed
      // name/phone/email are stored on the order only and never update a Customer row.
      const order = await tx.order.create({
        data: {
          orderNumber,
          customerId: authCustomerId,
          customerName: input.customerName,
          phone: input.phone,
          email: input.email || null,
          province: resolvedProvince,
          district: resolvedDistrict,
          municipality: input.municipality || '',
          wardNo: input.wardNo || '',
          streetTole: input.address || input.streetTole || '',
          deliveryNotes: input.deliveryNotes || null,
          pathaoCityId: input.pathaoCityId ?? null,
          pathaoCityName: input.pathaoCityName || null,
          pathaoZoneId: input.pathaoZoneId ?? null,
          pathaoZoneName: input.pathaoZoneName || null,
          pathaoAreaId: input.pathaoAreaId ?? null,
          pathaoAreaName: input.pathaoAreaName || null,
          subtotalNpr,
          discountNpr,
          couponCode: appliedCouponCode,
          deliveryFeeNpr,
          totalNpr,
          paymentMethod: input.paymentMethod,
          paymentStatus: 'pending',
          paymentProofUrl: proofUrl,
          status: input.paymentMethod === 'FONEPAY' ? 'pending_payment' : 'confirmed',
          idempotencyKey: input.idempotencyKey,
          items: { create: orderItemsData },
          history: {
            create: {
              status: input.paymentMethod === 'FONEPAY' ? 'pending_payment' : 'confirmed',
              note:
                input.paymentMethod === 'FONEPAY'
                  ? 'Order placed via Checkout by Fonepay — awaiting payment'
                  : 'Order placed via Cash on Delivery',
            },
          },
        },
        include: { items: true, history: true },
      });

      // Log blank stock & legacy inventory movements
      for (const m of blankMovementsToLog) {
        await tx.blankStockMovement.create({
          data: {
            blankStockId: m.blankStockId,
            delta: -m.quantity,
            reason: 'order_placed',
            note: `Order ${order.orderNumber} — ${m.label}`,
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
            note: `Order ${order.orderNumber}`,
            orderId: order.id,
          },
        });
      }

      // Clear cart
      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });

      return order;
    });

    res.status(201).json(createdOrder);

    // Cash on Delivery orders are confirmed now; Fonepay orders get their email once paid.
    if (createdOrder.status === 'confirmed') void sendOrderConfirmation(createdOrder.id);
  } catch (err) {
    next(err);
  }
});

cartCheckoutRouter.post('/orders/track', trackLimiter, async (req, res, next) => {
  try {
    const { orderNumber, phone } = trackOrderSchema.parse(req.body);

    const order = await prisma.order.findFirst({
      where: {
        orderNumber: { equals: orderNumber.trim(), mode: 'insensitive' },
        phone,
      },
      include: {
        items: {
          select: {
            productNameSnapshot: true,
            colourSnapshot: true,
            sizeSnapshot: true,
            quantity: true,
            lineTotalNpr: true,
          },
        },
        history: {
          orderBy: { createdAt: 'asc' },
          select: {
            status: true,
            note: true,
            createdAt: true,
          },
        },
      },
    });

    if (!order) {
      return res.status(404).json({
        error: 'No order found matching that Order Number and Phone Number',
      });
    }

    const fallbackTrackingUrl =
      [...order.history]
        .reverse()
        .find((h) => h.note && /^https?:\/\//i.test(h.note.trim()))
        ?.note?.trim() ?? null;

    // Do not expose private street address or internal notes
    res.json({
      orderNumber: order.orderNumber,
      status: order.status,
      statusLabel: ORDER_STATUS_LABELS[order.status as OrderStatus],
      trackingUrl: order.trackingUrl || fallbackTrackingUrl,
      paymentMethod: order.paymentMethod,
      totalNpr: order.totalNpr,
      district: order.district,
      province: order.province,
      createdAt: order.createdAt,
      items: order.items,
      timeline: order.history.map((h) => ({
        status: h.status,
        statusLabel: ORDER_STATUS_LABELS[h.status as OrderStatus],
        note: h.note,
        createdAt: h.createdAt,
      })),
    });
  } catch (err) {
    next(err);
  }
});

import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { requireCustomerAuth } from '../middleware/customerAuth';
import { settleFonepayIfPaid } from '../lib/payments';
import {
  fetchFonepayBanks,
  generateFonepayIntentQr,
  isFonepayConfigured,
} from '../lib/fonepay';

export const fonepayRouter = Router();

/** How long an issued QR is shown again instead of creating a new PRN. */
const QR_REUSE_MINUTES = 10;

function makeAlphanumericPrn(orderNumber: string): string {
  const clean = orderNumber.replace(/[^a-zA-Z0-9]/g, '');
  const rand = Math.random().toString(36).replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase();
  return `${clean}${rand}`.slice(0, 28);
}

// Get supported banks/wallets for mobile intent flow
fonepayRouter.get(
  '/payments/fonepay/banks',
  requireCustomerAuth,
  async (req, res, next) => {
    try {
      if (!isFonepayConfigured()) {
        return res.status(503).json({
          error: 'Fonepay payment gateway is not configured yet.',
        });
      }
      const banks = await fetchFonepayBanks();
      res.json({ banks });
    } catch (err) {
      next(err);
    }
  }
);

// Initiate or retrieve Fonepay QR/Intent session for an unpaid order
fonepayRouter.post(
  '/payments/fonepay/initiate',
  requireCustomerAuth,
  async (req, res, next) => {
    try {
      const { orderNumber } = req.body as { orderNumber?: string };
      if (!orderNumber) {
        return res.status(400).json({ error: 'orderNumber is required' });
      }

      const order = await prisma.order.findUnique({
        where: { orderNumber },
      });

      if (!order || order.customerId !== req.customer!.sub) {
        return res.status(404).json({ error: 'Order not found' });
      }
      if (order.paymentStatus === 'paid') {
        return res.json({ alreadyPaid: true, orderNumber: order.orderNumber });
      }
      if (order.status === 'cancelled') {
        return res.status(400).json({ error: 'This order has been cancelled.' });
      }

      // Audit F-09: a QR may already have been paid. Check every earlier PRN first, and
      // reuse a recent pending QR instead of issuing a new one.
      const settled = await settleFonepayIfPaid(order);
      if (settled.paid) {
        return res.json({ alreadyPaid: true, orderNumber: order.orderNumber });
      }
      const recent = await prisma.paymentAttempt.findFirst({
        where: {
          orderId: order.id,
          amountNpr: order.totalNpr,
          status: 'pending',
          qrString: { not: null },
          createdAt: { gt: new Date(Date.now() - QR_REUSE_MINUTES * 60 * 1000) },
        },
        orderBy: { createdAt: 'desc' },
      });
      if (recent) {
        return res.json({
          alreadyPaid: false,
          orderNumber: order.orderNumber,
          amountNpr: order.totalNpr,
          prn: recent.prn,
          qrString: recent.qrString,
          qrMessage: recent.qrMessage,
          websocketId: recent.websocketId,
        });
      }

      const cleanName = (order.customerName || '')
        .replace(/[^a-zA-Z0-9 ]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const billId = cleanName
        ? `${order.orderNumber}-${cleanName}`.slice(0, 45)
        : order.orderNumber;
      const referenceLabel = makeAlphanumericPrn(order.orderNumber);
      const qr = await generateFonepayIntentQr({
        amount: order.totalNpr,
        billId,
        referenceLabel,
      });

      const prn = qr.prn || referenceLabel;
      await prisma.$transaction([
        prisma.paymentAttempt.create({
          data: {
            orderId: order.id,
            prn,
            amountNpr: order.totalNpr,
            qrString: qr.qrString,
            qrMessage: qr.qrMessage,
            websocketId: qr.websocketId,
          },
        }),
        prisma.order.update({
          where: { id: order.id },
          data: { paymentMethod: 'FONEPAY', fonepayPrn: prn },
        }),
      ]);

      res.json({
        alreadyPaid: false,
        orderNumber: order.orderNumber,
        amountNpr: order.totalNpr,
        prn: qr.prn || referenceLabel,
        qrString: qr.qrString,
        qrMessage: qr.qrMessage,
        websocketId: qr.websocketId,
        qrDisplayName: qr.qrDisplayName,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Server-side verification of Fonepay payment status
fonepayRouter.post(
  '/payments/fonepay/verify',
  requireCustomerAuth,
  async (req, res, next) => {
    try {
      const { orderNumber } = req.body as { orderNumber?: string };
      if (!orderNumber) {
        return res.status(400).json({ error: 'orderNumber is required' });
      }

      const order = await prisma.order.findUnique({
        where: { orderNumber },
      });

      if (!order || order.customerId !== req.customer!.sub) {
        return res.status(404).json({ error: 'Order not found' });
      }

      if (order.paymentStatus === 'paid') {
        return res.json({
          paid: true,
          paymentStatus: 'success',
          orderNumber: order.orderNumber,
          traceId: order.fonepayTraceId,
        });
      }

      if (!order.fonepayPrn) {
        return res.status(400).json({
          error: 'No Fonepay payment reference found for this order.',
        });
      }

      // Checks every PRN ever issued for this order, not just the latest (audit F-09).
      const settled = await settleFonepayIfPaid(order);
      if (settled.paid) {
        return res.json({
          paid: true,
          paymentStatus: 'success',
          orderNumber: order.orderNumber,
          traceId: settled.statusRes.fonepayTraceId,
          message: settled.statusRes.paymentMessage || 'Payment verified successfully.',
        });
      }
      const statusRes = settled.lastStatus ?? { paymentStatus: 'pending', paymentMessage: '' };

      const rawMsg = statusRes.paymentMessage || '';
      const friendlyMsg =
        !rawMsg || rawMsg.toLowerCase().includes('not found')
          ? 'Payment not received yet. Please complete payment in your banking app and click Check Status again.'
          : rawMsg;

      return res.json({
        paid: false,
        paymentStatus: statusRes.paymentStatus || 'pending',
        message: friendlyMsg,
      });
    } catch (err) {
      next(err);
    }
  }
);

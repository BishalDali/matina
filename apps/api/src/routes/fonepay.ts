import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { requireCustomerAuth } from '../middleware/customerAuth';
import {
  checkFonepayPaymentStatus,
  fetchFonepayBanks,
  generateFonepayIntentQr,
  isFonepayConfigured,
} from '../lib/fonepay';

export const fonepayRouter = Router();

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
      const banks = await fetchFonepayBanks(req.customer?.phone);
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

      await prisma.order.update({
        where: { id: order.id },
        data: {
          paymentMethod: 'FONEPAY',
          fonepayPrn: qr.prn || referenceLabel,
        },
      });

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

      const statusRes = await checkFonepayPaymentStatus(order.fonepayPrn);
      const isSuccess =
        String(statusRes.paymentStatus).toLowerCase() === 'success';
      const paidAmount = Number(statusRes.totalTransactionAmount ?? 0);

      if (isSuccess && paidAmount >= order.totalNpr) {
        await prisma.$transaction(async (tx) => {
          await tx.order.update({
            where: { id: order.id },
            data: {
              paymentStatus: 'paid',
              fonepayTraceId: statusRes.fonepayTraceId
                ? String(statusRes.fonepayTraceId)
                : null,
              status: 'processing',
            },
          });
          await tx.orderStatusHistory.create({
            data: {
              orderId: order.id,
              status: 'processing',
              note: `Paid via Checkout by Fonepay (Trace ID: ${statusRes.fonepayTraceId ?? 'N/A'})`,
            },
          });
        });

        return res.json({
          paid: true,
          paymentStatus: 'success',
          orderNumber: order.orderNumber,
          traceId: statusRes.fonepayTraceId,
          message: statusRes.paymentMessage || 'Payment verified successfully.',
        });
      }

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

import { prisma } from './prisma';
import { isFonepayConfigured } from './fonepay';
import { getOrderPrns, settleFonepayIfPaid } from './payments';

/**
 * Audit F-09: unpaid Fonepay orders hold stock. Orders still in pending_payment after
 * PENDING_PAYMENT_TTL_MIN are checked with Fonepay one last time; if unpaid they are
 * cancelled and the stock they reserved is returned (with an inventory movement).
 */
export const PENDING_PAYMENT_TTL_MIN = 30;
const RUN_EVERY_MS = 5 * 60 * 1000;

export async function expireUnpaidOrders(now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - PENDING_PAYMENT_TTL_MIN * 60 * 1000);
  const stale = await prisma.order.findMany({
    where: { status: 'pending_payment', paymentStatus: { not: 'paid' }, createdAt: { lt: cutoff } },
    select: { id: true, orderNumber: true, totalNpr: true, fonepayPrn: true },
    orderBy: { createdAt: 'asc' },
    take: 50,
  });

  let cancelled = 0;
  for (const order of stale) {
    try {
      const prns = await getOrderPrns(order);
      if (prns.length > 0) {
        if (!isFonepayConfigured()) continue; // cannot confirm it is unpaid; try later
        const result = await settleFonepayIfPaid(order);
        if (result.paid) continue;
      }
      if (await cancelAndRestock(order.id)) cancelled++;
    } catch (err) {
      // Never cancel an order whose payment status we could not confirm.
      console.error(`[order-expiry] ${order.orderNumber}:`, (err as Error).message);
    }
  }
  return cancelled;
}

async function cancelAndRestock(orderId: string): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const res = await tx.order.updateMany({
      where: { id: orderId, status: 'pending_payment', paymentStatus: { not: 'paid' } },
      data: { status: 'cancelled', paymentStatus: 'failed' },
    });
    if (res.count === 0) return false;

    const order = await tx.order.findUniqueOrThrow({
      where: { id: orderId },
      select: { orderNumber: true, couponCode: true },
    });
    const note = `Order ${order.orderNumber}: payment not received within ${PENDING_PAYMENT_TTL_MIN} minutes`;

    // Reverse exactly what was reserved when the order was placed.
    const blankMoves = await tx.blankStockMovement.findMany({
      where: { orderId, reason: 'order_placed' },
    });
    for (const m of blankMoves) {
      await tx.blankStock.update({
        where: { id: m.blankStockId },
        data: { availableQty: { increment: -m.delta } },
      });
      await tx.blankStockMovement.create({
        data: { blankStockId: m.blankStockId, delta: -m.delta, reason: 'order_cancelled', note, orderId },
      });
    }
    const invMoves = await tx.inventoryMovement.findMany({
      where: { orderId, reason: 'order_placed' },
    });
    for (const m of invMoves) {
      await tx.inventory.updateMany({
        where: { variantId: m.variantId },
        data: { availableQty: { increment: -m.delta } },
      });
      await tx.inventoryMovement.create({
        data: { variantId: m.variantId, delta: -m.delta, reason: 'order_cancelled', note, orderId },
      });
    }
    if (order.couponCode) {
      await tx.coupon.updateMany({
        where: { code: order.couponCode, usedCount: { gt: 0 } },
        data: { usedCount: { decrement: 1 } },
      });
    }

    await tx.orderStatusHistory.create({
      data: {
        orderId,
        status: 'cancelled',
        note: `Automatically cancelled: payment not received within ${PENDING_PAYMENT_TTL_MIN} minutes. Stock released.`,
      },
    });
    return true;
  });
}

export function startPendingPaymentExpiryJob(): void {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      const n = await expireUnpaidOrders();
      if (n > 0) console.log(`[order-expiry] cancelled ${n} unpaid order(s)`);
    } catch (err) {
      console.error('[order-expiry] run failed:', (err as Error).message);
    } finally {
      running = false;
    }
  };
  setTimeout(run, 30 * 1000).unref();
  setInterval(run, RUN_EVERY_MS).unref();
}

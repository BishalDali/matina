import { Prisma } from '@prisma/client';
import { prisma } from './prisma';
import { checkFonepayPaymentStatus, FonepayStatusResponse } from './fonepay';
import { sendOrderConfirmation } from './emails';

type Tx = Prisma.TransactionClient;

/** All Fonepay PRNs ever issued for an order, newest first (audit F-09). */
export async function getOrderPrns(order: { id: string; fonepayPrn: string | null }): Promise<string[]> {
  const attempts = await prisma.paymentAttempt.findMany({
    where: { orderId: order.id },
    orderBy: { createdAt: 'desc' },
    select: { prn: true },
  });
  const prns = attempts.map((a) => a.prn);
  if (order.fonepayPrn && !prns.includes(order.fonepayPrn)) prns.push(order.fonepayPrn);
  return prns;
}

export type SettleResult =
  | { paid: true; prn: string; statusRes: FonepayStatusResponse }
  | { paid: false; lastStatus: FonepayStatusResponse | null };

/**
 * Checks every PRN of an unpaid order with Fonepay. If any shows a successful payment of
 * at least the order total, the order is marked paid/confirmed exactly once.
 */
export async function settleFonepayIfPaid(order: {
  id: string;
  totalNpr: number;
  fonepayPrn: string | null;
}): Promise<SettleResult> {
  const prns = await getOrderPrns(order);
  let lastStatus: FonepayStatusResponse | null = null;

  for (const prn of prns) {
    const statusRes = await checkFonepayPaymentStatus(prn);
    if (!lastStatus) lastStatus = statusRes;
    const status = String(statusRes.paymentStatus ?? '').toLowerCase();
    await prisma.paymentAttempt.updateMany({ where: { prn }, data: { status: status || 'pending' } });

    const paidAmount = Number(statusRes.totalTransactionAmount ?? 0);
    if (status === 'success' && paidAmount >= order.totalNpr) {
      await markOrderPaid(order.id, prn, statusRes);
      return { paid: true, prn, statusRes };
    }
  }
  return { paid: false, lastStatus };
}

async function markOrderPaid(orderId: string, prn: string, statusRes: FonepayStatusResponse) {
  const confirmedNow = await prisma.$transaction(async (tx: Tx) => {
    const current = await tx.order.findUniqueOrThrow({
      where: { id: orderId },
      select: { status: true },
    });
    // A payment that arrives after the order expired is recorded, but the order stays
    // cancelled (its stock was released) so staff can refund or re-create it.
    const expired = current.status === 'cancelled';
    // Guarded update: only the first caller flips the order to paid.
    const res = await tx.order.updateMany({
      where: { id: orderId, paymentStatus: { not: 'paid' } },
      data: {
        paymentStatus: 'paid',
        fonepayPrn: prn,
        fonepayTraceId: statusRes.fonepayTraceId ? String(statusRes.fonepayTraceId) : null,
        ...(expired ? {} : { status: 'confirmed' as const }),
      },
    });
    if (res.count === 0) return false;
    await tx.orderStatusHistory.create({
      data: {
        orderId,
        status: expired ? 'cancelled' : 'confirmed',
        note: expired
          ? `Fonepay payment received after the order expired (Trace ID: ${statusRes.fonepayTraceId ?? 'N/A'}). Refund or re-create the order.`
          : `Paid via Checkout by Fonepay (Trace ID: ${statusRes.fonepayTraceId ?? 'N/A'})`,
      },
    });
    return !expired;
  });
  // Exactly one caller flips the order to paid, so the confirmation is sent once.
  if (confirmedNow) void sendOrderConfirmation(orderId);
}

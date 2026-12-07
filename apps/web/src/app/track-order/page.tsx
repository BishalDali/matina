'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { formatNPR, ORDER_STATUS_LABELS, OrderStatus } from '@matina/shared';
import { apiFetch } from '@/lib/api';
import { useCustomerAuth } from '@/components/CustomerAuthContext';

interface TrackedOrder {
  orderNumber: string;
  status: string;
  statusLabel: string;
  trackingUrl?: string | null;
  paymentProofUrl?: string | null;
  paymentMethod: string;
  totalNpr: number;
  district: string;
  province: string;
  createdAt: string;
  items: Array<{
    productNameSnapshot: string;
    colourSnapshot: string;
    sizeSnapshot: string;
    quantity: number;
    lineTotalNpr: number;
  }>;
  timeline: Array<{
    status: string;
    statusLabel: string;
    note: string | null;
    createdAt: string;
  }>;
}

interface AuthOrderRow {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  trackingUrl?: string | null;
  paymentProofUrl?: string | null;
  paymentMethod: string;
  totalNpr: number;
  district: string;
  province: string;
  createdAt: string;
  items: Array<{
    productNameSnapshot: string;
    colourSnapshot: string;
    sizeSnapshot: string;
    quantity: number;
    lineTotalNpr: number;
  }>;
  history: Array<{
    status: OrderStatus;
    note: string | null;
    createdAt: string;
  }>;
}

function mapAuthOrder(o: AuthOrderRow): TrackedOrder {
  return {
    orderNumber: o.orderNumber,
    status: o.status,
    statusLabel: ORDER_STATUS_LABELS[o.status] || o.status,
    trackingUrl: o.trackingUrl,
    paymentProofUrl: o.paymentProofUrl,
    paymentMethod: o.paymentMethod,
    totalNpr: o.totalNpr,
    district: o.district,
    province: o.province,
    createdAt: o.createdAt,
    items: o.items,
    timeline: (o.history || []).map((h) => ({
      status: h.status,
      statusLabel: ORDER_STATUS_LABELS[h.status] || h.status,
      note: h.note,
      createdAt: h.createdAt,
    })),
  };
}

function OrderTrackCard({ order }: { order: TrackedOrder }) {
  const [showTrackingIframe, setShowTrackingIframe] = useState(false);
  const [showProof, setShowProof] = useState(false);

  return (
    <div className="space-y-6 border border-cream bg-ivory p-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-cream pb-4">
        <div>
          <p className="text-xs uppercase tracking-wider text-charcoal/60">Order</p>
          <p className="font-serif text-2xl font-semibold">{order.orderNumber}</p>
          <p className="mt-0.5 text-xs text-charcoal/55">
            {new Date(order.createdAt).toLocaleString()}
          </p>
        </div>
        <div className="text-right">
          <span className="inline-block bg-terracotta px-3 py-1 text-xs font-semibold uppercase tracking-wider text-ivory">
            {order.statusLabel}
          </span>
          <p className="mt-1 text-xs text-charcoal/60">
            {order.district}, {order.province} &bull; {formatNPR(order.totalNpr)} ({order.paymentMethod})
          </p>
        </div>
      </div>

      <div>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-charcoal/60">
          Status Timeline
        </h2>
        <ol className="mt-4 space-y-4 border-l-2 border-terracotta/40 pl-5">
          {order.timeline.map((step, idx) => (
            <li key={idx} className="relative">
              <span className="absolute -left-[25px] top-1 h-2.5 w-2.5 rounded-full bg-terracotta" />
              <p className="text-sm font-semibold text-charcoal">{step.statusLabel}</p>
              {step.note &&
                (/^https?:\/\//i.test(step.note.trim()) ? (
                  <a
                    href={step.note.trim()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="break-all text-xs text-terracotta underline"
                  >
                    View Courier Tracking
                  </a>
                ) : (
                  <p className="text-xs text-charcoal/70">{step.note}</p>
                ))}
              <p className="text-[11px] text-charcoal/50">
                {new Date(step.createdAt).toLocaleString()}
              </p>
            </li>
          ))}
        </ol>
      </div>

      {order.trackingUrl && (
        <div className="border-t border-cream pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-charcoal/60">
              Pathao Delivery Tracking
            </h2>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShowTrackingIframe((prev) => !prev)}
                className="border border-terracotta px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wider text-terracotta transition-colors hover:bg-terracotta hover:text-ivory"
              >
                {showTrackingIframe ? 'Hide Live Tracking' : 'Show Live Tracking'}
              </button>
              <a
                href={order.trackingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-semibold uppercase tracking-wider text-charcoal/70 hover:text-terracotta hover:underline"
              >
                Open in Pathao &nearr;
              </a>
            </div>
          </div>
          {showTrackingIframe && (
            <div className="mt-3 overflow-hidden border border-cream bg-white">
              <iframe
                src={order.trackingUrl}
                title={`Pathao Delivery Tracking for ${order.orderNumber}`}
                className="h-[580px] w-full border-0"
                loading="lazy"
              />
            </div>
          )}
        </div>
      )}

      {order.paymentProofUrl && (
        <div className="border-t border-cream pt-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-charcoal/60">
              Payment Proof
            </h2>
            <button
              type="button"
              onClick={() => setShowProof((prev) => !prev)}
              className="border border-charcoal px-3 py-1 text-xs font-semibold uppercase text-charcoal hover:bg-charcoal hover:text-ivory"
            >
              {showProof ? 'Hide Screenshot' : 'View Screenshot'}
            </button>
          </div>
          {showProof && (
            <div className="mt-3 overflow-hidden border border-cream bg-white p-2">
              <img
                src={order.paymentProofUrl}
                alt={`Payment proof for ${order.orderNumber}`}
                className="mx-auto max-h-80 w-auto object-contain"
              />
            </div>
          )}
        </div>
      )}

      <div className="border-t border-cream pt-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-charcoal/60">
          Items
        </h2>
        <ul className="mt-2 divide-y divide-cream text-sm">
          {order.items.map((it, idx) => (
            <li key={idx} className="flex justify-between py-2">
              <span>
                {it.productNameSnapshot} ({it.colourSnapshot} / {it.sizeSnapshot}) &times;{' '}
                {it.quantity}
              </span>
              <span className="font-medium">{formatNPR(it.lineTotalNpr)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export default function TrackOrderPage() {
  const { customer, loading: authLoading } = useCustomerAuth();
  const [myOrders, setMyOrders] = useState<TrackedOrder[]>([]);
  const [loadingMyOrders, setLoadingMyOrders] = useState(false);

  const [orderNumber, setOrderNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [result, setResult] = useState<TrackedOrder | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!customer) {
      setMyOrders([]);
      return;
    }
    setLoadingMyOrders(true);
    apiFetch<AuthOrderRow[]>('/auth/orders')
      .then((rows) => setMyOrders(rows.map(mapAuthOrder)))
      .catch(() => {})
      .finally(() => setLoadingMyOrders(false));
  }, [customer]);

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const data = await apiFetch<TrackedOrder>('/orders/track', {
        method: 'POST',
        body: JSON.stringify({ orderNumber, phone }),
      });
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to find order');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
      <h1 className="font-serif text-4xl font-medium text-charcoal">Track Your Order</h1>
      <p className="mt-2 text-sm text-charcoal/70">
        {customer
          ? `Signed in as ${customer.fullName}. View your orders below or look up another order by Order Number & Phone.`
          : 'Sign in to automatically see your orders, or enter your Order Number and Mobile Number below.'}
      </p>

      {!authLoading && customer && (
        <div className="mt-8 space-y-5">
          <h2 className="font-serif text-2xl font-medium text-charcoal">Your Orders</h2>
          {loadingMyOrders ? (
            <p className="text-sm text-charcoal/60">Loading your orders...</p>
          ) : myOrders.length === 0 ? (
            <div className="border border-cream bg-stone/40 p-6 text-sm text-charcoal/70">
              You haven&apos;t placed any orders yet.{' '}
              <Link href="/shop" className="font-semibold text-terracotta underline">
                Browse the collection
              </Link>
            </div>
          ) : (
            <div className="space-y-6">
              {myOrders.map((ord) => (
                <OrderTrackCard key={ord.orderNumber} order={ord} />
              ))}
            </div>
          )}
        </div>
      )}

      {!authLoading && !customer && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border border-cream bg-stone/40 p-4 text-sm">
          <span className="text-charcoal/80">
            Have an account? Sign in to see all your orders automatically.
          </span>
          <Link
            href="/login?next=/track-order"
            className="border border-charcoal px-4 py-2 text-xs font-semibold uppercase tracking-wider text-charcoal hover:bg-charcoal hover:text-ivory"
          >
            Sign In
          </Link>
        </div>
      )}

      <div className="mt-10 border-t border-cream pt-8">
        <h2 className="font-serif text-2xl font-medium text-charcoal">
          {customer ? 'Track Another Order' : 'Lookup by Order Number & Mobile'}
        </h2>
        <form
          onSubmit={handleTrack}
          className="mt-4 grid gap-4 border border-cream bg-stone/40 p-6 sm:grid-cols-3"
        >
          <input
            required
            value={orderNumber}
            onChange={(e) => setOrderNumber(e.target.value)}
            placeholder="Order Number (e.g. MTN-2026-...)"
            className="border border-cream bg-ivory px-3.5 py-2.5 text-sm"
          />
          <input
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Mobile Number (98XXXXXXXX)"
            className="border border-cream bg-ivory px-3.5 py-2.5 text-sm"
          />
          <button
            type="submit"
            disabled={loading}
            className="bg-terracotta px-6 py-2.5 text-xs font-semibold uppercase tracking-widest text-ivory hover:bg-maroon"
          >
            {loading ? 'Checking...' : 'Track Order'}
          </button>
        </form>

        {error && (
          <div className="mt-6 border border-red-700/30 bg-red-50 p-4 text-sm text-red-900">
            {error}
          </div>
        )}

        {result && (
          <div className="mt-8">
            <OrderTrackCard order={result} />
          </div>
        )}
      </div>
    </div>
  );
}

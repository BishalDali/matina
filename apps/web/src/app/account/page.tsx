'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { formatNPR, ORDER_STATUS_LABELS, OrderStatus } from '@matina/shared';
import { apiFetch } from '@/lib/api';
import { useCustomerAuth } from '@/components/CustomerAuthContext';

interface CustomerOrder {
  id: string;
  orderNumber: string;
  totalNpr: number;
  paymentMethod: string;
  paymentStatus: string;
  paymentProofUrl?: string | null;
  status: OrderStatus;
  trackingUrl?: string | null;
  createdAt: string;
  items: Array<{
    id: string;
    productNameSnapshot: string;
    colourSnapshot: string;
    sizeSnapshot: string;
    quantity: number;
  }>;
}

export default function AccountPage() {
  const router = useRouter();
  const { customer, loading, logout } = useCustomerAuth();
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [expandedTrackingId, setExpandedTrackingId] = useState<string | null>(null);
  const [expandedProofId, setExpandedProofId] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && !customer) {
      // Keep ?order=… so a link from the confirmation email lands on that order after sign-in.
      router.replace(`/login?next=${encodeURIComponent(`/account${window.location.search}`)}`);
    } else if (customer) {
      apiFetch<CustomerOrder[]>('/auth/orders')
        .then(setOrders)
        .catch(() => {});
    }
  }, [customer, loading, router]);

  // Scroll to the order named in ?order= (from the "View your order" email button).
  useEffect(() => {
    if (orders.length === 0) return;
    const wanted = new URLSearchParams(window.location.search).get('order');
    if (!wanted) return;
    document.getElementById(`order-${wanted}`)?.scrollIntoView({ block: 'start' });
  }, [orders]);

  if (loading || !customer) {
    return <div className="py-20 text-center text-sm">Loading account...</div>;
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-cream pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-terracotta">
            My Account
          </p>
          <h1 className="mt-1 font-serif text-4xl font-medium text-charcoal">
            {customer.fullName}
          </h1>
          <p className="mt-1 text-sm text-charcoal/70">
            {customer.phone} {customer.email ? `• ${customer.email}` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={async () => {
            await logout();
            router.push('/');
          }}
          className="border border-charcoal px-5 py-2 text-xs font-semibold uppercase tracking-wider hover:bg-charcoal hover:text-ivory"
        >
          Sign Out
        </button>
      </div>

      <h2 className="mt-10 font-serif text-2xl font-medium">Order History</h2>

      {orders.length === 0 ? (
        <div className="mt-4 border border-cream bg-stone/40 p-10 text-center text-sm">
          <p>You haven&apos;t placed any orders yet.</p>
          <Link
            href="/shop"
            className="mt-4 inline-block bg-terracotta px-6 py-2.5 text-xs font-semibold uppercase tracking-widest text-ivory"
          >
            Start Shopping
          </Link>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {orders.map((o) => (
            <div key={o.id} id={`order-${o.orderNumber}`} className="scroll-mt-24 border border-cream bg-ivory p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cream pb-3">
                <div>
                  <p className="font-serif text-xl font-semibold">{o.orderNumber}</p>
                  <p className="text-xs text-charcoal/60">
                    {new Date(o.createdAt).toLocaleString()} &bull; {o.paymentMethod} ({o.paymentStatus})
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="bg-stone px-3 py-1 text-xs font-semibold uppercase">
                    {ORDER_STATUS_LABELS[o.status]}
                  </span>
                  <span className="font-semibold">{formatNPR(o.totalNpr)}</span>
                  {o.trackingUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedTrackingId(expandedTrackingId === o.id ? null : o.id)
                      }
                      className="border border-terracotta px-3 py-1 text-xs font-semibold uppercase text-terracotta hover:bg-terracotta hover:text-ivory"
                    >
                      {expandedTrackingId === o.id ? 'Hide Tracking' : 'Track Delivery'}
                    </button>
                  )}
                  {o.paymentProofUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedProofId(expandedProofId === o.id ? null : o.id)
                      }
                      className="border border-charcoal px-3 py-1 text-xs font-semibold uppercase text-charcoal hover:bg-charcoal hover:text-ivory"
                    >
                      {expandedProofId === o.id ? 'Hide Payment Proof' : 'Payment Proof'}
                    </button>
                  )}
                </div>
              </div>
              <ul className="mt-3 space-y-1 text-xs text-charcoal/80">
                {o.items.map((it) => (
                  <li key={it.id}>
                    {it.productNameSnapshot} ({it.colourSnapshot} / {it.sizeSnapshot}) &times; {it.quantity}
                  </li>
                ))}
              </ul>
              {o.paymentProofUrl && expandedProofId === o.id && (
                <div className="mt-4 border-t border-cream pt-4">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-charcoal/60">
                      Uploaded Payment Screenshot
                    </span>
                    <a
                      href={o.paymentProofUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-semibold uppercase tracking-wider text-terracotta hover:underline"
                    >
                      Open Full Image &nearr;
                    </a>
                  </div>
                  <div className="overflow-hidden border border-cream bg-white p-2">
                    <img
                      src={o.paymentProofUrl}
                      alt={`Payment proof for ${o.orderNumber}`}
                      className="max-h-80 w-auto mx-auto object-contain"
                    />
                  </div>
                </div>
              )}
              {o.trackingUrl && expandedTrackingId === o.id && (
                <div className="mt-4 border-t border-cream pt-4">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-charcoal/60">
                      Live Pathao Delivery Tracking
                    </span>
                    <a
                      href={o.trackingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-semibold uppercase tracking-wider text-terracotta hover:underline"
                    >
                      Open in Pathao &nearr;
                    </a>
                  </div>
                  <div className="overflow-hidden border border-cream bg-white">
                    <iframe
                      src={o.trackingUrl}
                      title={`Pathao Tracking for ${o.orderNumber}`}
                      className="h-[540px] w-full border-0"
                      loading="lazy"
                    />
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

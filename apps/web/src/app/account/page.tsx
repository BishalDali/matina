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
  status: OrderStatus;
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

  useEffect(() => {
    if (!loading && !customer) {
      router.replace('/login?next=/account');
    } else if (customer) {
      apiFetch<CustomerOrder[]>('/auth/orders')
        .then(setOrders)
        .catch(() => {});
    }
  }, [customer, loading, router]);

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
            <div key={o.id} className="border border-cream bg-ivory p-5">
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
                  {o.paymentMethod === 'FONEPAY' && o.paymentStatus !== 'paid' && o.status !== 'cancelled' && (
                    <Link
                      href={`/pay/fonepay/${o.orderNumber}`}
                      className="bg-[#ce2027] px-3 py-1.5 text-xs font-semibold uppercase text-white"
                    >
                      Pay Now
                    </Link>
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
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

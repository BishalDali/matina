'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  NEPAL_DISTRICTS_BY_PROVINCE,
  NEPAL_PROVINCES,
  formatNPR,
  isCodEligibleDistrict,
} from '@matina/shared';
import { API_URL, apiFetch } from '@/lib/api';
import { useCart } from '@/components/CartContext';
import { useCustomerAuth } from '@/components/CustomerAuthContext';
import {
  CheckoutByFonepayLockup,
  FonepayNetworkIcon,
} from '@/components/FonepayBadge';

export default function CheckoutPage() {
  const router = useRouter();
  const { cart, refreshCart } = useCart();
  const { customer, loading: authLoading } = useCustomerAuth();

  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [province, setProvince] = useState<string>('Bagmati');
  const [district, setDistrict] = useState<string>('Kathmandu');
  const [address, setAddress] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [pathaoCities, setPathaoCities] = useState<Array<{ city_id: number; city_name: string }>>([]);
  const [pathaoZones, setPathaoZones] = useState<Array<{ zone_id: number; zone_name: string }>>([]);
  const [pathaoAreas, setPathaoAreas] = useState<Array<{ area_id: number; area_name: string }>>([]);
  const [pathaoCityId, setPathaoCityId] = useState<number | ''>('');
  const [pathaoCityName, setPathaoCityName] = useState('');
  const [pathaoZoneId, setPathaoZoneId] = useState<number | ''>('');
  const [pathaoZoneName, setPathaoZoneName] = useState('');
  const [pathaoAreaId, setPathaoAreaId] = useState<number | ''>('');
  const [pathaoAreaName, setPathaoAreaName] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'FONEPAY' | 'COD'>('FONEPAY');

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discountNpr: number } | null>(null);
  const [couponError, setCouponError] = useState('');

  const [deliveryFeeNpr, setDeliveryFeeNpr] = useState(100);
  const [paymentProofUrl, setPaymentProofUrl] = useState('');
  const [uploadingProof, setUploadingProof] = useState(false);
  const [proofError, setProofError] = useState('');
  const [draftHydrated, setDraftHydrated] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`
  );

  useEffect(() => {
    try {
      const raw = localStorage.getItem('matina_checkout_draft');
      if (raw) {
        const draft = JSON.parse(raw);
        if (draft.customerName) setCustomerName(draft.customerName);
        if (draft.phone) setPhone(draft.phone);
        if (draft.email) setEmail(draft.email);
        if (draft.province) setProvince(draft.province);
        if (draft.district) setDistrict(draft.district);
        if (draft.address) setAddress(draft.address);
        if (draft.deliveryNotes) setDeliveryNotes(draft.deliveryNotes);
        if (draft.pathaoCityId) setPathaoCityId(draft.pathaoCityId);
        if (draft.pathaoCityName) setPathaoCityName(draft.pathaoCityName);
        if (draft.pathaoZoneId) setPathaoZoneId(draft.pathaoZoneId);
        if (draft.pathaoZoneName) setPathaoZoneName(draft.pathaoZoneName);
        if (draft.pathaoAreaId) setPathaoAreaId(draft.pathaoAreaId);
        if (draft.pathaoAreaName) setPathaoAreaName(draft.pathaoAreaName);
        if (draft.paymentMethod === 'COD' || draft.paymentMethod === 'FONEPAY') {
          setPaymentMethod(draft.paymentMethod);
        }
        if (draft.couponInput) setCouponInput(draft.couponInput);
        if (draft.appliedCoupon) setAppliedCoupon(draft.appliedCoupon);
        if (draft.paymentProofUrl) setPaymentProofUrl(draft.paymentProofUrl);
        if (draft.idempotencyKey) setIdempotencyKey(draft.idempotencyKey);
      }
    } catch {
      // ignore corrupted draft
    } finally {
      setDraftHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!draftHydrated) return;
    try {
      localStorage.setItem(
        'matina_checkout_draft',
        JSON.stringify({
          customerName,
          phone,
          email,
          province,
          district,
          address,
          deliveryNotes,
          pathaoCityId,
          pathaoCityName,
          pathaoZoneId,
          pathaoZoneName,
          pathaoAreaId,
          pathaoAreaName,
          paymentMethod,
          couponInput,
          appliedCoupon,
          paymentProofUrl,
          idempotencyKey,
        })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [
    draftHydrated,
    customerName,
    phone,
    email,
    province,
    district,
    address,
    deliveryNotes,
    pathaoCityId,
    pathaoCityName,
    pathaoZoneId,
    pathaoZoneName,
    pathaoAreaId,
    pathaoAreaName,
    paymentMethod,
    couponInput,
    appliedCoupon,
    paymentProofUrl,
    idempotencyKey,
  ]);

  useEffect(() => {
    if (customer) {
      setCustomerName((prev) => prev || customer.fullName);
      setPhone((prev) => prev || customer.phone);
      setEmail((prev) => prev || customer.email || '');
    }
  }, [customer]);

  useEffect(() => {
    apiFetch<Array<{ city_id: number; city_name: string }>>('/storefront/pathao/cities')
      .then(setPathaoCities)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!pathaoCityId) {
      setPathaoZones([]);
      return;
    }
    apiFetch<Array<{ zone_id: number; zone_name: string }>>(
      `/storefront/pathao/cities/${pathaoCityId}/zones`
    )
      .then(setPathaoZones)
      .catch(() => setPathaoZones([]));
  }, [pathaoCityId]);

  useEffect(() => {
    if (!pathaoZoneId) {
      setPathaoAreas([]);
      return;
    }
    apiFetch<Array<{ area_id: number; area_name: string }>>(
      `/storefront/pathao/zones/${pathaoZoneId}/areas`
    )
      .then(setPathaoAreas)
      .catch(() => setPathaoAreas([]));
  }, [pathaoZoneId]);

  useEffect(() => {
    apiFetch<{ deliveryFeeNpr: number }>('/checkout/delivery-fee', {
      method: 'POST',
      body: JSON.stringify({ province, district }),
    })
      .then((res) => setDeliveryFeeNpr(res.deliveryFeeNpr))
      .catch(() => {});
  }, [province, district, cart.subtotalNpr]);

  const codAllowed = isCodEligibleDistrict(district);

  useEffect(() => {
    if (!codAllowed && paymentMethod === 'COD') {
      setPaymentMethod('FONEPAY');
    }
  }, [codAllowed, paymentMethod]);

  const handleProvinceChange = (nextProvince: string) => {
    setProvince(nextProvince);
    const districts = NEPAL_DISTRICTS_BY_PROVINCE[nextProvince] || [];
    setDistrict(districts[0] || '');
  };

  const applyCoupon = async () => {
    setCouponError('');
    try {
      const res = await apiFetch<{ valid: boolean; code: string; discountNpr: number }>(
        '/checkout/validate-coupon',
        { method: 'POST', body: JSON.stringify({ code: couponInput }) }
      );
      setAppliedCoupon({ code: res.code, discountNpr: res.discountNpr });
    } catch (err) {
      setAppliedCoupon(null);
      setCouponError(err instanceof Error ? err.message : 'Invalid coupon');
    }
  };

  const discountNpr = appliedCoupon?.discountNpr ?? 0;
  const totalPayable = Math.max(0, cart.subtotalNpr - discountNpr + deliveryFeeNpr);

  const handleProofUpload = async (file: File) => {
    setProofError('');
    setUploadingProof(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch(`${API_URL}/checkout/upload-proof`, {
        method: 'POST',
        credentials: 'include',
        body: fd,
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Failed to upload screenshot');
      }
      const data = (await res.json()) as { url: string };
      setPaymentProofUrl(data.url);
    } catch (err) {
      setProofError(err instanceof Error ? err.message : 'Failed to upload screenshot');
    } finally {
      setUploadingProof(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (paymentMethod === 'FONEPAY' && !paymentProofUrl) {
      setSubmitError('Please scan the Fonepay QR and upload your payment screenshot before completing your order.');
      return;
    }
    setSubmitting(true);
    setSubmitError('');

    try {
      const order = await apiFetch<{ orderNumber: string; paymentMethod: string }>('/orders', {
        method: 'POST',
        body: JSON.stringify({
          customerName,
          phone,
          email,
          province,
          district,
          address,
          deliveryNotes,
          pathaoCityId,
          pathaoCityName,
          pathaoZoneId,
          pathaoZoneName,
          pathaoAreaId,
          pathaoAreaName,
          couponCode: appliedCoupon?.code || '',
          paymentMethod,
          paymentProofUrl: paymentMethod === 'FONEPAY' ? paymentProofUrl : '',
          ...(pathaoCityId ? { pathaoCityId: Number(pathaoCityId), pathaoCityName } : {}),
          ...(pathaoZoneId ? { pathaoZoneId: Number(pathaoZoneId), pathaoZoneName } : {}),
          ...(pathaoAreaId ? { pathaoAreaId: Number(pathaoAreaId), pathaoAreaName } : {}),
          idempotencyKey,
        }),
      });
      try {
        localStorage.removeItem('matina_checkout_draft');
      } catch {}
      await refreshCart();
      router.push(`/order-confirmation/${order.orderNumber}`);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not place order');
      setSubmitting(false);
    }
  };

  if (authLoading) {
    return <div className="py-20 text-center text-sm">Checking account session...</div>;
  }

  if (!customer) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <div className="border border-cream bg-ivory p-8 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-terracotta">
            Account Required
          </p>
          <h1 className="mt-2 font-serif text-3xl font-medium text-charcoal">
            Sign in to complete your purchase
          </h1>
          <p className="mt-3 text-sm text-charcoal/70">
            For secure payment and order tracking, please sign in or create an account before checking out. Your shopping bag will be saved.
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <Link
              href="/login?next=/checkout"
              className="bg-terracotta px-7 py-3 text-xs font-semibold uppercase tracking-widest text-ivory hover:bg-maroon"
            >
              Sign In
            </Link>
            <Link
              href="/register?next=/checkout"
              className="border border-charcoal px-7 py-3 text-xs font-semibold uppercase tracking-widest text-charcoal hover:bg-charcoal hover:text-ivory"
            >
              Create Account
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (cart.items.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <h1 className="font-serif text-3xl">Your bag is empty</h1>
        <p className="mt-2 text-sm text-charcoal/70">Add items to your bag before checking out.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="font-serif text-4xl font-medium text-charcoal">Checkout</h1>

      <form onSubmit={handleSubmit} className="mt-8 grid gap-10 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="border border-cream bg-ivory p-6">
            <h2 className="font-serif text-2xl">Contact Details</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider">Full Name *</label>
                <input
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="mt-1.5 w-full border border-cream bg-ivory px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider">Mobile Number *</label>
                <input
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1.5 w-full border border-cream bg-ivory px-3.5 py-2.5 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold uppercase tracking-wider">Email (Optional)</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1.5 w-full border border-cream bg-ivory px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>
          </div>

          <div className="border border-cream bg-ivory p-6">
            <h2 className="font-serif text-2xl">Delivery Address (Nepal)</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider">Province *</label>
                <select
                  value={province}
                  onChange={(e) => handleProvinceChange(e.target.value)}
                  className="mt-1.5 w-full border border-cream bg-ivory px-3.5 py-2.5 text-sm"
                >
                  {NEPAL_PROVINCES.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider">District *</label>
                <select
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="mt-1.5 w-full border border-cream bg-ivory px-3.5 py-2.5 text-sm"
                >
                  {(NEPAL_DISTRICTS_BY_PROVINCE[province] || []).map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
              {pathaoCities.length > 0 && (
                <>
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider">
                      Delivery City (Pathao) *
                    </label>
                    <select
                      required
                      value={pathaoCityId}
                      onChange={(e) => {
                        const nextId = e.target.value ? Number(e.target.value) : '';
                        const city = pathaoCities.find((c) => c.city_id === nextId);
                        setPathaoCityId(nextId);
                        setPathaoCityName(city?.city_name || '');
                        setPathaoZoneId('');
                        setPathaoZoneName('');
                        setPathaoAreaId('');
                        setPathaoAreaName('');
                      }}
                      className="mt-1.5 w-full border border-cream bg-ivory px-3.5 py-2.5 text-sm"
                    >
                      <option value="">Select City...</option>
                      {pathaoCities.map((c) => (
                        <option key={c.city_id} value={c.city_id}>
                          {c.city_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider">
                      Delivery Zone (Pathao) *
                    </label>
                    <select
                      required
                      disabled={!pathaoCityId}
                      value={pathaoZoneId}
                      onChange={(e) => {
                        const nextId = e.target.value ? Number(e.target.value) : '';
                        const zone = pathaoZones.find((z) => z.zone_id === nextId);
                        setPathaoZoneId(nextId);
                        setPathaoZoneName(zone?.zone_name || '');
                        setPathaoAreaId('');
                        setPathaoAreaName('');
                      }}
                      className="mt-1.5 w-full border border-cream bg-ivory px-3.5 py-2.5 text-sm disabled:opacity-50"
                    >
                      <option value="">Select Zone...</option>
                      {pathaoZones.map((z) => (
                        <option key={z.zone_id} value={z.zone_id}>
                          {z.zone_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  {pathaoAreas.length > 0 && (
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold uppercase tracking-wider">
                        Delivery Area (Optional)
                      </label>
                      <select
                        value={pathaoAreaId}
                        onChange={(e) => {
                          const nextId = e.target.value ? Number(e.target.value) : '';
                          const area = pathaoAreas.find((a) => a.area_id === nextId);
                          setPathaoAreaId(nextId);
                          setPathaoAreaName(area?.area_name || '');
                        }}
                        className="mt-1.5 w-full border border-cream bg-ivory px-3.5 py-2.5 text-sm"
                      >
                        <option value="">Select Area (Optional)...</option>
                        {pathaoAreas.map((a) => (
                          <option key={a.area_id} value={a.area_id}>
                            {a.area_name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </>
              )}
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold uppercase tracking-wider">
                  Full Address *
                </label>
                <input
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="mt-1.5 w-full border border-cream bg-ivory px-3.5 py-2.5 text-sm"
                  placeholder="Mangalbazar, Lalitpur-16, near Patan Museum"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold uppercase tracking-wider">
                  Delivery Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={deliveryNotes}
                  onChange={(e) => setDeliveryNotes(e.target.value)}
                  className="mt-1.5 w-full border border-cream bg-ivory px-3.5 py-2 text-sm"
                  placeholder="Call before arriving..."
                />
              </div>
            </div>
          </div>

          {/* Payment Method Selection */}
          <div className="border border-cream bg-ivory p-6 space-y-4">
            <h2 className="font-serif text-2xl">Select Payment Method</h2>

            {!codAllowed && (
              <div
                role="alert"
                className="border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900"
              >
                <span className="font-semibold">Cash on Delivery unavailable:</span> COD is only
                available for deliveries within <span className="font-semibold">Kathmandu, Bhaktapur, and Lalitpur</span>.
                Please complete your order using Fonepay for <span className="font-semibold">{district || 'this district'}</span>.
              </div>
            )}

            <label
              className={`flex cursor-pointer items-center justify-between border p-4 transition-colors ${
                paymentMethod === 'FONEPAY'
                  ? 'border-[#CE2027] bg-red-50/40'
                  : 'border-cream bg-white'
              }`}
            >
              <div className="flex items-center gap-4">
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === 'FONEPAY'}
                  onChange={() => setPaymentMethod('FONEPAY')}
                  className="accent-[#CE2027]"
                />
                <FonepayNetworkIcon className="h-9 w-9 shrink-0" />
                <CheckoutByFonepayLockup />
              </div>
              <span className="hidden text-xs text-charcoal/65 sm:inline">
                Direct QR Payment + Screenshot
              </span>
            </label>

            {paymentMethod === 'FONEPAY' && (
              <div className="border border-[#CE2027]/30 bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cream pb-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#CE2027]">
                      Scan &amp; Pay via Fonepay QR
                    </p>
                    <p className="mt-0.5 text-xs text-charcoal/70">
                      Scan with eSewa, Khalti, Fonepay, or any Mobile Banking app, then upload your payment screenshot below.
                    </p>
                  </div>
                  <span className="bg-stone px-3 py-1 text-sm font-semibold text-charcoal">
                    Pay {formatNPR(totalPayable)}
                  </span>
                </div>

                <div className="grid gap-5 sm:grid-cols-2 items-center">
                  <div className="mx-auto flex w-full max-w-[240px] flex-col items-center gap-2">
                    <div className="w-full overflow-hidden border border-cream bg-white p-2 shadow-sm">
                      <img
                        src="/images/fonepay-qr.jpg?v=2"
                        alt="Matina Clothing Fonepay QR"
                        className="w-full h-auto object-contain"
                      />
                    </div>
                    <a
                      href="/images/fonepay-qr.jpg?v=2"
                      download="matina-fonepay-qr.jpg"
                      className="inline-flex w-full items-center justify-center border border-charcoal bg-ivory px-3 py-2 text-xs font-semibold uppercase tracking-wider text-charcoal transition-colors hover:bg-charcoal hover:text-ivory"
                    >
                      Download QR
                    </a>
                  </div>

                  <div className="space-y-3">
                    <p className="text-xs font-semibold uppercase tracking-wider text-charcoal">
                      Upload Payment Screenshot *
                    </p>
                    {paymentProofUrl ? (
                      <div className="space-y-2 border border-emerald-700/30 bg-emerald-50/50 p-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-emerald-900">
                            Screenshot uploaded (saved)
                          </span>
                          <button
                            type="button"
                            onClick={() => setPaymentProofUrl('')}
                            className="text-xs text-red-700 hover:underline"
                          >
                            Remove
                          </button>
                        </div>
                        <a
                          href={paymentProofUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block overflow-hidden border border-cream bg-white"
                        >
                          <img
                            src={paymentProofUrl}
                            alt="Uploaded payment proof"
                            className="max-h-44 w-full object-contain"
                          />
                        </a>
                      </div>
                    ) : (
                      <label className="flex cursor-pointer flex-col items-center justify-center border-2 border-dashed border-charcoal/25 bg-ivory/60 px-4 py-6 text-center transition-colors hover:border-[#CE2027]">
                        <span className="text-xs font-semibold uppercase tracking-wider text-charcoal">
                          {uploadingProof ? 'Uploading Screenshot...' : 'Click to Upload Payment Screenshot'}
                        </span>
                        <span className="mt-1 text-[11px] text-charcoal/60">
                          PNG or JPG (saved automatically if you refresh)
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          disabled={uploadingProof}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) handleProofUpload(file);
                          }}
                          className="hidden"
                        />
                      </label>
                    )}
                    {proofError && <p className="text-xs text-red-700">{proofError}</p>}
                  </div>
                </div>
              </div>
            )}

            <label
              className={`flex items-center justify-between border p-4 transition-colors ${
                !codAllowed
                  ? 'cursor-not-allowed border-cream bg-stone/30 opacity-55'
                  : paymentMethod === 'COD'
                  ? 'cursor-pointer border-terracotta bg-stone/50'
                  : 'cursor-pointer border-cream bg-white'
              }`}
            >
              <div className="flex items-center gap-4">
                <input
                  type="radio"
                  name="paymentMethod"
                  disabled={!codAllowed}
                  checked={codAllowed && paymentMethod === 'COD'}
                  onChange={() => {
                    if (codAllowed) setPaymentMethod('COD');
                  }}
                  className="accent-terracotta"
                />
                <div>
                  <p className="text-sm font-semibold text-charcoal">Cash on Delivery (COD)</p>
                  <p className="text-xs text-charcoal/65">
                    {codAllowed
                      ? 'Pay in cash when your order arrives'
                      : 'Available only in Kathmandu, Bhaktapur & Lalitpur'}
                  </p>
                </div>
              </div>
              {!codAllowed && (
                <span className="hidden text-[11px] font-medium uppercase tracking-wider text-amber-800 sm:inline">
                  Valley Only
                </span>
              )}
            </label>
          </div>
        </div>

        {/* Summary */}
        <div className="h-fit border border-cream bg-stone/50 p-6">
          <h2 className="font-serif text-2xl">Order Summary</h2>
          <div className="mt-4 divide-y divide-cream text-sm">
            {cart.items.map((item) => (
              <div key={item.id} className="flex justify-between py-2.5">
                <div>
                  <p className="font-medium">{item.productName}</p>
                  <p className="text-xs text-charcoal/65">
                    {item.colourName} / {item.size} &times; {item.quantity}
                  </p>
                </div>
                <span>{formatNPR(item.lineTotalNpr)}</span>
              </div>
            ))}
          </div>

          <div className="mt-4 flex gap-2">
            <input
              value={couponInput}
              onChange={(e) => setCouponInput(e.target.value)}
              placeholder="Coupon code"
              className="flex-1 border border-cream bg-ivory px-3 py-2 text-xs uppercase"
            />
            <button
              type="button"
              onClick={applyCoupon}
              className="border border-charcoal px-4 py-2 text-xs font-semibold uppercase"
            >
              Apply
            </button>
          </div>
          {couponError && <p className="mt-1.5 text-xs text-red-700">{couponError}</p>}
          {appliedCoupon && (
            <p className="mt-1.5 text-xs text-emerald-800">
              Coupon {appliedCoupon.code} applied (-{formatNPR(appliedCoupon.discountNpr)})
            </p>
          )}

          <div className="mt-5 space-y-2 border-t border-cream pt-4 text-sm">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>{formatNPR(cart.subtotalNpr)}</span>
            </div>
            {discountNpr > 0 && (
              <div className="flex justify-between text-emerald-800">
                <span>Discount</span>
                <span>-{formatNPR(discountNpr)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span>Delivery Fee</span>
              <span>{deliveryFeeNpr === 0 ? 'FREE' : formatNPR(deliveryFeeNpr)}</span>
            </div>
            <div className="flex justify-between border-t border-cream pt-3 text-base font-semibold">
              <span>Total Payable</span>
              <span>{formatNPR(totalPayable)}</span>
            </div>
          </div>

          {submitError && (
            <div className="mt-4 border border-red-700/30 bg-red-50 p-3 text-xs text-red-900">
              {submitError}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || uploadingProof || (paymentMethod === 'FONEPAY' && !paymentProofUrl)}
            className={`mt-6 w-full py-3.5 text-xs font-semibold uppercase tracking-[0.2em] text-white disabled:opacity-50 ${
              paymentMethod === 'FONEPAY'
                ? 'bg-[#CE2027] hover:bg-[#b01b21]'
                : 'bg-terracotta hover:bg-maroon'
            }`}
          >
            {submitting
              ? 'Processing...'
              : paymentMethod === 'FONEPAY'
              ? paymentProofUrl
                ? 'Complete QR Order'
                : 'Upload Screenshot to Complete Order'
              : 'Place COD Order'}
          </button>
        </div>
      </form>
    </div>
  );
}

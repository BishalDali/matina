import React, { useCallback, useEffect, useState } from 'react';
import { Edit2, Trash2 } from 'lucide-react';
import { calculateDiscountPercent, formatNPR } from '@matina/shared';
import { adminFetch } from '../lib/api';

interface OfferRow {
  id: string;
  productId: string;
  offerPriceNpr: number;
  startsAt: string;
  endsAt: string | null;
  isActive: boolean;
  product?: { name: string; basePriceNpr: number };
}

interface ProductOption {
  id: string;
  name: string;
  basePriceNpr: number;
  status: string;
}

export function OffersPage() {
  const [offers, setOffers] = useState<OfferRow[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const [productId, setProductId] = useState('');
  const [offerPriceNpr, setOfferPriceNpr] = useState<number | ''>('');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [isActive, setIsActive] = useState(true);

  const load = useCallback(async () => {
    const [offerRows, productRows] = await Promise.all([
      adminFetch<OfferRow[]>('/admin/offers'),
      adminFetch<ProductOption[]>('/admin/products'),
    ]);
    setOffers(offerRows);
    setProducts(productRows);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const openCreate = () => {
    setEditingId(null);
    const first = products[0];
    setProductId(first?.id || '');
    setOfferPriceNpr('');
    setStartsAt('');
    setEndsAt('');
    setIsActive(true);
    setShowModal(true);
  };

  const openEdit = (o: OfferRow) => {
    setEditingId(o.id);
    setProductId(o.productId);
    setOfferPriceNpr(o.offerPriceNpr);
    setStartsAt(o.startsAt ? o.startsAt.slice(0, 16) : '');
    setEndsAt(o.endsAt ? o.endsAt.slice(0, 16) : '');
    setIsActive(o.isActive);
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productId || !offerPriceNpr) return;

    const payload = {
      productId,
      offerPriceNpr: Number(offerPriceNpr),
      ...(startsAt ? { startsAt: new Date(startsAt).toISOString() } : {}),
      endsAt: endsAt ? new Date(endsAt).toISOString() : null,
      isActive,
    };

    if (editingId) {
      await adminFetch(`/admin/offers/${editingId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    } else {
      await adminFetch('/admin/offers', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }
    setShowModal(false);
    load();
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this offer?')) return;
    await adminFetch(`/admin/offers/${id}`, { method: 'DELETE' });
    load();
  };

  const toggleActive = async (o: OfferRow) => {
    await adminFetch(`/admin/offers/${o.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !o.isActive }),
    });
    load();
  };

  const selectedProduct = products.find((p) => p.id === productId);
  const discountPreview =
    selectedProduct && offerPriceNpr && Number(offerPriceNpr) < selectedProduct.basePriceNpr
      ? calculateDiscountPercent(selectedProduct.basePriceNpr, Number(offerPriceNpr))
      : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Prices &amp; Offers</h1>
          <p className="text-xs text-gray-500">
            Select a product to set promotional pricing and schedule offers.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search product..."
            className="border border-gray-300 bg-white px-3 py-1.5 text-sm"
          />
          <button
            type="button"
            onClick={openCreate}
            className="bg-terracotta px-4 py-2 text-xs font-semibold uppercase tracking-wider text-ivory"
          >
            + Add Offer
          </button>
        </div>
      </div>

      <div className="overflow-x-auto border bg-white">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b bg-gray-50 text-xs uppercase text-gray-500">
              <th className="p-3">Product</th>
              <th className="p-3">Regular Price</th>
              <th className="p-3">Offer Price</th>
              <th className="p-3">Discount</th>
              <th className="p-3">Schedule</th>
              <th className="p-3">Active</th>
              <th className="p-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {offers
              .filter((o) => {
                const q = search.trim().toLowerCase();
                if (!q) return true;
                return (
                  (o.product?.name || '').toLowerCase().includes(q) ||
                  String(o.offerPriceNpr).includes(q)
                );
              })
              .map((o) => {
              const regular = o.product?.basePriceNpr ?? 0;
              const pct =
                regular > 0 && o.offerPriceNpr < regular
                  ? calculateDiscountPercent(regular, o.offerPriceNpr)
                  : 0;
              return (
                <tr key={o.id} className="border-b last:border-0">
                  <td className="p-3 font-medium">
                    {o.product?.name || o.productId}
                  </td>
                  <td className="p-3 text-gray-500">
                    {regular > 0 ? formatNPR(regular) : '—'}
                  </td>
                  <td className="p-3 font-semibold text-terracotta">
                    {formatNPR(o.offerPriceNpr)}
                  </td>
                  <td className="p-3 text-xs">
                    {pct > 0 ? (
                      <span className="bg-terracotta/10 px-2 py-0.5 font-semibold text-terracotta">
                        {pct}% OFF
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="p-3 text-xs text-gray-500">
                    {o.startsAt ? new Date(o.startsAt).toLocaleDateString() : 'Now'}
                    {' → '}
                    {o.endsAt ? new Date(o.endsAt).toLocaleDateString() : 'No end'}
                  </td>
                  <td className="p-3">
                    <button
                      type="button"
                      onClick={() => toggleActive(o)}
                      className={`px-2 py-0.5 text-xs uppercase ${
                        o.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      {o.isActive ? 'Active' : 'Inactive'}
                    </button>
                  </td>
                  <td className="p-3">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => openEdit(o)}
                        className="flex items-center gap-1 text-xs font-medium text-charcoal hover:text-terracotta"
                      >
                        <Edit2 className="h-3.5 w-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(o.id)}
                        className="flex items-center gap-1 text-xs text-red-600 hover:underline"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {offers.length === 0 && (
              <tr>
                <td colSpan={7} className="p-6 text-center text-xs text-gray-400">
                  No offers created yet. Click &ldquo;+ Add Offer&rdquo; to set a promotional price.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[92vh] w-full max-w-md overflow-y-auto bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b pb-2">
              <h2 className="text-lg font-semibold">
                {editingId ? 'Edit Offer' : 'Add Offer'}
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-xs text-gray-500 hover:text-charcoal"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase">Product *</label>
                <select
                  required
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                  className="mt-1 w-full border px-3 py-2 text-sm"
                >
                  <option value="" disabled>
                    Select a product...
                  </option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatNPR(p.basePriceNpr)})
                    </option>
                  ))}
                </select>
                {selectedProduct && (
                  <p className="mt-1 text-[11px] text-gray-500">
                    Regular price: {formatNPR(selectedProduct.basePriceNpr)}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase">
                  Offer Price (NPR) *
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  value={offerPriceNpr}
                  onChange={(e) =>
                    setOfferPriceNpr(e.target.value ? Number(e.target.value) : '')
                  }
                  className="mt-1 w-full border px-3 py-2 text-sm"
                  placeholder="e.g. 2499"
                />
                {discountPreview > 0 && (
                  <p className="mt-1 text-[11px] font-semibold text-terracotta">
                    {discountPreview}% OFF regular price
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase">Starts At</label>
                  <input
                    type="datetime-local"
                    value={startsAt}
                    onChange={(e) => setStartsAt(e.target.value)}
                    className="mt-1 w-full border px-2 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase">Ends At</label>
                  <input
                    type="datetime-local"
                    value={endsAt}
                    onChange={(e) => setEndsAt(e.target.value)}
                    className="mt-1 w-full border px-2 py-2 text-xs"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="accent-terracotta"
                />
                Offer is Active
              </label>

              <button
                type="submit"
                className="w-full bg-terracotta py-2.5 text-xs font-semibold uppercase text-ivory"
              >
                {editingId ? 'Update Offer' : 'Save Offer'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

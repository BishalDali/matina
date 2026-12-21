import { useEffect, useState, useCallback } from 'react';
import { adminFetch, API_URL } from '../lib/api';
import { ColorPresetPicker } from '../components/ColorPresetPicker';

interface BlankStockRow {
  id: string;
  categoryId: string;
  productTypeId: string | null;
  colourName: string;
  colourHex: string;
  size: string;
  availableQty: number;
  lowStockThreshold: number;
  category: { id: string; name: string; slug: string };
  productType?: { id: string; name: string; slug: string } | null;
  _count?: { variants: number };
}

interface CategoryOption {
  id: string;
  name: string;
}

interface ProductTypeOption {
  id: string;
  name: string;
  isActive?: boolean;
}

const COMMON_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

export function InventoryPage() {
  const [rows, setRows] = useState<BlankStockRow[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [productTypes, setProductTypes] = useState<ProductTypeOption[]>([]);
  const [filter, setFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [productTypeFilter, setProductTypeFilter] = useState('');
  const [search, setSearch] = useState('');

  // Add / Restock form state
  const [categoryId, setCategoryId] = useState('');
  const [productTypeId, setProductTypeId] = useState('');
  const [colourName, setColourName] = useState('Black');
  const [colourHex, setColourHex] = useState('#1C1917');
  const [size, setSize] = useState('M');
  const [availableQty, setAvailableQty] = useState(10);
  const [lowStockThreshold, setLowStockThreshold] = useState(5);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (filter) params.set('filter', filter);
    if (categoryFilter) params.set('categoryId', categoryFilter);
    if (productTypeFilter) params.set('productTypeId', productTypeFilter);
    const qs = params.toString() ? `?${params.toString()}` : '';
    const data = await adminFetch<BlankStockRow[]>(`/admin/inventory${qs}`);
    setRows(data);
  }, [filter, categoryFilter, productTypeFilter]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    adminFetch<CategoryOption[]>('/admin/categories').then((cats) => {
      setCategories(cats);
      if (cats.length > 0 && !categoryId) {
        setCategoryId(cats[0].id);
      }
    });
    adminFetch<ProductTypeOption[]>('/admin/product-types')
      .then((types) => setProductTypes(types.filter((t) => t.isActive !== false)))
      .catch(() => {});
  }, []);

  const handleAddBlank = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await adminFetch('/admin/inventory', {
        method: 'POST',
        body: JSON.stringify({
          categoryId,
          productTypeId: productTypeId || null,
          colourName,
          colourHex,
          size,
          availableQty,
          lowStockThreshold,
        }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add blank stock');
    } finally {
      setSaving(false);
    }
  };

  const adjust = async (blankStockId: string, delta: number) => {
    setError(null);
    try {
      await adminFetch('/admin/inventory/adjust', {
        method: 'POST',
        body: JSON.stringify({
          blankStockId,
          delta,
          reason: delta > 0 ? 'restock' : 'manual_adjustment',
          note: 'Quick adjustment from Blank Stock view',
        }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to adjust stock');
    }
  };

  const handleDelete = async (row: BlankStockRow) => {
    setError(null);
    setDeletingId(row.id);
    try {
      await adminFetch(`/admin/inventory/${row.id}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete blank stock');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Blank Stock / Inventory</h1>
          <p className="mt-1 text-xs text-gray-500">
            Track blank garments by Category, Colour &amp; Size. All designs in a category share these pools and print on order.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search category, colour, size..."
            className="border border-gray-300 bg-white px-3 py-1.5 text-sm"
          />
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="border border-gray-300 bg-white px-3 py-1.5 text-sm"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            value={productTypeFilter}
            onChange={(e) => setProductTypeFilter(e.target.value)}
            className="border border-gray-300 bg-white px-3 py-1.5 text-sm"
          >
            <option value="">All Product Types</option>
            <option value="none">Default / Untyped</option>
            {productTypes.map((pt) => (
              <option key={pt.id} value={pt.id}>
                {pt.name}
              </option>
            ))}
          </select>
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="border border-gray-300 bg-white px-3 py-1.5 text-sm"
          >
            <option value="">All Blank Pools</option>
            <option value="low">Low Stock</option>
            <option value="out">Out of Stock</option>
          </select>
          <a
            href={`${API_URL}/admin/inventory/export`}
            target="_blank"
            rel="noreferrer"
            className="border border-charcoal bg-white px-4 py-1.5 text-xs font-semibold uppercase"
          >
            Export CSV
          </a>
        </div>
      </div>

      <form onSubmit={handleAddBlank} className="space-y-4 border bg-white p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider">
            Add / Restock Blank Garment Pool
          </h2>
          {error && <span className="text-xs text-red-600">{error}</span>}
        </div>

        <ColorPresetPicker
          selectedName={colourName}
          selectedHex={colourHex}
          onSelect={(name, hex) => {
            setColourName(name);
            setColourHex(hex);
          }}
        />

        <div className="grid gap-3 sm:grid-cols-7">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-[11px] uppercase text-gray-500">Category</label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              required
              className="w-full border px-2.5 py-1.5 text-sm"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] uppercase text-gray-500">Product Type</label>
            <select
              value={productTypeId}
              onChange={(e) => setProductTypeId(e.target.value)}
              className="w-full border px-2.5 py-1.5 text-sm"
            >
              <option value="">Default / Any</option>
              {productTypes.map((pt) => (
                <option key={pt.id} value={pt.id}>
                  {pt.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] uppercase text-gray-500">Colour Name</label>
            <input
              value={colourName}
              onChange={(e) => setColourName(e.target.value)}
              required
              placeholder="e.g. Black"
              className="w-full border px-2.5 py-1.5 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] uppercase text-gray-500">Swatch</label>
            <input
              type="color"
              value={colourHex}
              onChange={(e) => setColourHex(e.target.value)}
              className="h-9 w-full cursor-pointer border p-0.5"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] uppercase text-gray-500">Size</label>
            <select
              value={COMMON_SIZES.includes(size) ? size : ''}
              onChange={(e) => {
                if (e.target.value) setSize(e.target.value);
              }}
              className="w-full border px-2.5 py-1.5 text-sm"
            >
              {COMMON_SIZES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] uppercase text-gray-500">Qty</label>
            <input
              type="number"
              min={0}
              value={availableQty}
              onChange={(e) => setAvailableQty(Number(e.target.value))}
              required
              className="w-full border px-2.5 py-1.5 text-sm"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-gray-500">
            <span>Low-stock alert at:</span>
            <input
              type="number"
              min={0}
              value={lowStockThreshold}
              onChange={(e) => setLowStockThreshold(Number(e.target.value))}
              className="w-16 border px-2 py-1 text-xs text-charcoal"
            />
          </div>
          <button
            type="submit"
            disabled={saving || !categoryId}
            className="bg-charcoal px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:bg-terracotta disabled:opacity-50"
          >
            {saving ? 'Saving...' : '+ Add / Restock Blank'}
          </button>
        </div>
      </form>

      <div className="overflow-x-auto border bg-white">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b bg-gray-50 text-xs uppercase text-gray-500">
              <th className="p-3">Category</th>
              <th className="p-3">Product Type</th>
              <th className="p-3">Colour</th>
              <th className="p-3">Size</th>
              <th className="p-3">Designs Linked</th>
              <th className="p-3">Available Blanks</th>
              <th className="p-3">Quick Adjust</th>
            </tr>
          </thead>
          <tbody>
            {rows
              .filter((r) => {
                const q = search.trim().toLowerCase();
                if (!q) return true;
                return (
                  r.category.name.toLowerCase().includes(q) ||
                  (r.productType?.name || 'default').toLowerCase().includes(q) ||
                  r.colourName.toLowerCase().includes(q) ||
                  r.size.toLowerCase().includes(q)
                );
              })
              .map((r) => (
              <tr key={r.id} className="border-b last:border-0">
                <td className="p-3 font-medium">{r.category.name}</td>
                <td className="p-3 text-xs text-gray-600">
                  {r.productType ? (
                    <span className="border border-gray-300 bg-gray-50 px-2 py-0.5 font-medium text-charcoal">
                      {r.productType.name}
                    </span>
                  ) : (
                    <span className="text-gray-400">Default</span>
                  )}
                </td>
                <td className="p-3">
                  <span className="inline-flex items-center gap-2">
                    <span
                      className="inline-block h-3.5 w-3.5 rounded-full border border-charcoal/20"
                      style={{ backgroundColor: r.colourHex || '#1C1917' }}
                    />
                    {r.colourName}
                  </span>
                </td>
                <td className="p-3 font-medium">{r.size}</td>
                <td className="p-3 text-xs text-gray-500">
                  {r._count?.variants ?? 0} design(s)
                </td>
                <td className="p-3">
                  <span
                    className={`font-semibold ${
                      r.availableQty <= 0
                        ? 'text-red-700'
                        : r.availableQty <= r.lowStockThreshold
                        ? 'text-amber-700'
                        : 'text-emerald-800'
                    }`}
                  >
                    {r.availableQty}
                  </span>
                </td>
                <td className="p-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => adjust(r.id, 1)}
                    className="border px-2.5 py-0.5 text-xs hover:bg-gray-100"
                  >
                    +1
                  </button>
                  <button
                    type="button"
                    onClick={() => adjust(r.id, 5)}
                    className="border px-2.5 py-0.5 text-xs hover:bg-gray-100"
                  >
                    +5
                  </button>
                  <button
                    type="button"
                    onClick={() => adjust(r.id, 10)}
                    className="border px-2.5 py-0.5 text-xs hover:bg-gray-100"
                  >
                    +10
                  </button>
                  <button
                    type="button"
                    disabled={r.availableQty <= 0}
                    onClick={() => adjust(r.id, -1)}
                    className="border px-2.5 py-0.5 text-xs hover:bg-gray-100 disabled:opacity-40"
                  >
                    -1
                  </button>
                  {confirmDeleteId === r.id ? (
                    <span className="ml-2 inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={deletingId === r.id}
                        onClick={() => handleDelete(r)}
                        className="bg-red-600 px-2 py-0.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                      >
                        {deletingId === r.id ? 'Deleting...' : 'Confirm'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="border px-2 py-0.5 text-xs hover:bg-gray-100"
                      >
                        Cancel
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(r.id)}
                      className="ml-2 text-xs text-red-600 hover:underline"
                    >
                      Delete
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="p-6 text-center text-sm text-gray-500">
                  No blank stock pools yet. Add one above (e.g. T-Shirts / Black / M = 10).
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { adminFetch } from '../lib/api';
import { ImageUploader } from '../components/ImageUploader';

export interface ProductTypeSizeChartRow {
  size: string;
  widthInches: string;
  lengthInches: string;
}

interface ProductTypeRow {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  sizeChartImageUrl: string | null;
  sizeChartJson: ProductTypeSizeChartRow[] | null;
  fabricCare: string | null;
  displayOrder: number;
  isActive: boolean;
  _count?: { products: number };
}

const EMPTY_ROW = (): ProductTypeSizeChartRow => ({
  size: '',
  widthInches: '',
  lengthInches: '',
});

export function ProductTypesPage() {
  const [rows, setRows] = useState<ProductTypeRow[]>([]);
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [sizeChartImageUrl, setSizeChartImageUrl] = useState('');
  const [sizeChartRows, setSizeChartRows] = useState<ProductTypeSizeChartRow[]>([]);
  const [fabricCare, setFabricCare] = useState('');
  const [displayOrder, setDisplayOrder] = useState(0);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const data = await adminFetch<ProductTypeRow[]>('/admin/product-types');
    setRows(data);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const openCreate = () => {
    setEditingId(null);
    setName('');
    setSlug('');
    setDescription('');
    setSizeChartImageUrl('');
    setSizeChartRows([]);
    setFabricCare('');
    setDisplayOrder(rows.length + 1);
    setShowModal(true);
  };

  const openEdit = (pt: ProductTypeRow) => {
    setEditingId(pt.id);
    setName(pt.name);
    setSlug(pt.slug);
    setDescription(pt.description || '');
    setSizeChartImageUrl(pt.sizeChartImageUrl || '');
    setSizeChartRows(Array.isArray(pt.sizeChartJson) ? pt.sizeChartJson : []);
    setFabricCare(pt.fabricCare || '');
    setDisplayOrder(pt.displayOrder ?? 0);
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const cleanRows = sizeChartRows.filter(
        (r) => r.size.trim() || r.widthInches.trim() || r.lengthInches.trim()
      );
      const payload = {
        name: name.trim(),
        slug: (slug || name).trim().toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        description: description.trim() || null,
        sizeChartImageUrl: sizeChartImageUrl.trim() || null,
        sizeChartJson: cleanRows.length > 0 ? cleanRows : null,
        fabricCare: fabricCare.trim() || null,
        displayOrder: Number(displayOrder) || 0,
      };
      if (editingId) {
        await adminFetch(`/admin/product-types/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        await adminFetch('/admin/product-types', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setShowModal(false);
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (pt: ProductTypeRow) => {
    await adminFetch(`/admin/product-types/${pt.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !pt.isActive }),
    });
    await load();
  };

  const handleDelete = async (pt: ProductTypeRow) => {
    if (!window.confirm(`Delete product type "${pt.name}"?`)) return;
    await adminFetch(`/admin/product-types/${pt.id}`, { method: 'DELETE' });
    await load();
  };

  const filteredRows = rows.filter((pt) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return pt.name.toLowerCase().includes(q) || pt.slug.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-semibold">Product Types</h1>
          <p className="text-xs text-gray-500">
            Configure product types (e.g. Uniclo, Combed Cotton, Oversized) with display order,
            type-specific size charts, and fabric care details. Lower display order appears first
            and is selected by default.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search product types..."
            className="border border-gray-300 bg-white px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={openCreate}
            className="bg-charcoal px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:bg-terracotta"
          >
            + Add Product Type
          </button>
        </div>
      </div>

      <div className="overflow-x-auto border bg-white">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b bg-gray-50 text-xs uppercase text-gray-500">
              <th className="p-3">Order</th>
              <th className="p-3">Name</th>
              <th className="p-3">Slug</th>
              <th className="p-3">Size Chart</th>
              <th className="p-3">Fabric Care</th>
              <th className="p-3">Products</th>
              <th className="p-3">Active</th>
              <th className="p-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredRows.map((pt) => (
              <tr key={pt.id} className="border-b last:border-0">
                <td className="p-3 font-medium">{pt.displayOrder}</td>
                <td className="p-3 font-medium">{pt.name}</td>
                <td className="p-3 text-xs text-gray-500">{pt.slug}</td>
                <td className="p-3 text-xs">
                  {Array.isArray(pt.sizeChartJson) && pt.sizeChartJson.length > 0 ? (
                    <span className="border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-emerald-800">
                      {pt.sizeChartJson.length} sizes{pt.sizeChartImageUrl ? ' + diagram' : ''}
                    </span>
                  ) : pt.sizeChartImageUrl ? (
                    <span className="border border-amber-200 bg-amber-50 px-2 py-0.5 text-amber-800">
                      Diagram only
                    </span>
                  ) : (
                    <span className="text-gray-400">Category fallback</span>
                  )}
                </td>
                <td className="p-3 text-xs text-gray-600">
                  {pt.fabricCare ? (
                    <span className="line-clamp-1 max-w-xs">{pt.fabricCare}</span>
                  ) : (
                    <span className="text-gray-400">None</span>
                  )}
                </td>
                <td className="p-3 text-xs text-gray-500">{pt._count?.products ?? 0}</td>
                <td className="p-3">
                  <button
                    type="button"
                    onClick={() => handleToggle(pt)}
                    className={`px-2 py-0.5 text-xs ${
                      pt.isActive
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    {pt.isActive ? 'Yes' : 'No'}
                  </button>
                </td>
                <td className="p-3 space-x-3 text-xs">
                  <button
                    type="button"
                    onClick={() => openEdit(pt)}
                    className="font-semibold text-charcoal underline hover:text-terracotta"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(pt)}
                    className="text-red-600 underline hover:text-red-800"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
            {filteredRows.length === 0 && (
              <tr>
                <td colSpan={8} className="p-6 text-center text-sm text-gray-500">
                  No product types found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b pb-3">
              <h2 className="font-serif text-xl font-semibold">
                {editingId ? 'Edit Product Type' : 'Create Product Type'}
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-xs uppercase text-gray-500 hover:text-charcoal"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs uppercase text-gray-500">Type Name *</label>
                  <input
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (!editingId) {
                        setSlug(
                          e.target.value
                            .toLowerCase()
                            .replace(/[^a-z0-9]+/g, '-')
                            .replace(/^-|-$/g, '')
                        );
                      }
                    }}
                    required
                    placeholder="e.g. Uniclo, Combed Cotton"
                    className="w-full border px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs uppercase text-gray-500">Slug *</label>
                  <input
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    required
                    className="w-full border px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs uppercase text-gray-500">
                    Display Order (1 = First / Default)
                  </label>
                  <input
                    type="number"
                    value={displayOrder}
                    onChange={(e) => setDisplayOrder(Number(e.target.value))}
                    className="w-full border px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs uppercase text-gray-500">Description</label>
                  <input
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Optional short note"
                    className="w-full border px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs uppercase text-gray-500">
                  Fabric Care Details
                </label>
                <textarea
                  rows={3}
                  value={fabricCare}
                  onChange={(e) => setFabricCare(e.target.value)}
                  placeholder="e.g. 100% Combed Cotton, 240 GSM. Machine wash cold, do not tumble dry..."
                  className="w-full border px-3 py-2 text-sm"
                />
              </div>

              <div className="space-y-3 border border-gray-200 bg-gray-50/70 p-4">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-700">
                    Size Chart Diagram Image
                  </h3>
                  <p className="mt-0.5 text-[11px] text-gray-500">
                    Shown alongside the size measurement box on the product page when this type is
                    selected.
                  </p>
                </div>
                <ImageUploader
                  label="Size Chart Diagram Image"
                  recommendedSize="800 × 600 px (PNG/JPG)"
                  value={sizeChartImageUrl}
                  onChange={(url) => setSizeChartImageUrl(url)}
                />
              </div>

              <div className="space-y-3 border border-gray-200 bg-gray-50/70 p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-700">
                      Product Type Size Chart
                    </h3>
                    <p className="mt-0.5 text-[11px] text-gray-500">
                      Shown on the product detail page when a size is selected for this product
                      type.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSizeChartRows((prev) => [...prev, EMPTY_ROW()])}
                    className="border border-charcoal bg-white px-3 py-1 text-xs font-semibold hover:bg-charcoal hover:text-white"
                  >
                    + Add Size Row
                  </button>
                </div>

                {sizeChartRows.length === 0 ? (
                  <p className="text-xs text-gray-500">
                    No size chart rows yet. Falls back to the category size chart if empty.
                  </p>
                ) : (
                  <div className="space-y-2">
                    <div className="grid grid-cols-12 gap-2 text-[10px] font-semibold uppercase text-gray-500">
                      <span className="col-span-3">Size</span>
                      <span className="col-span-4">Width (in)</span>
                      <span className="col-span-4">Length (in)</span>
                      <span className="col-span-1"></span>
                    </div>
                    {sizeChartRows.map((row, idx) => (
                      <div key={idx} className="grid grid-cols-12 items-center gap-2">
                        <input
                          value={row.size}
                          onChange={(e) => {
                            const next = [...sizeChartRows];
                            next[idx] = { ...next[idx], size: e.target.value };
                            setSizeChartRows(next);
                          }}
                          placeholder="M"
                          className="col-span-3 border bg-white px-2 py-1.5 text-sm"
                        />
                        <input
                          value={row.widthInches}
                          onChange={(e) => {
                            const next = [...sizeChartRows];
                            next[idx] = { ...next[idx], widthInches: e.target.value };
                            setSizeChartRows(next);
                          }}
                          placeholder="22"
                          className="col-span-4 border bg-white px-2 py-1.5 text-sm"
                        />
                        <input
                          value={row.lengthInches}
                          onChange={(e) => {
                            const next = [...sizeChartRows];
                            next[idx] = { ...next[idx], lengthInches: e.target.value };
                            setSizeChartRows(next);
                          }}
                          placeholder="25"
                          className="col-span-4 border bg-white px-2 py-1.5 text-sm"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setSizeChartRows((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="col-span-1 text-center text-xs text-red-600 hover:underline"
                          title="Remove row"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-3 border-t pt-4">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="border px-4 py-2 text-xs uppercase"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="bg-charcoal px-5 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:bg-terracotta disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingId ? 'Save Product Type' : 'Create Product Type'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

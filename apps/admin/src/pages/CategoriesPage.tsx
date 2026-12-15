import { useCallback, useEffect, useState } from 'react';
import { adminFetch } from '../lib/api';
import { ImageUploader } from '../components/ImageUploader';

export interface CategorySizeChartRow {
  size: string;
  widthInches: string;
  lengthInches: string;
  recommendedWeight: string;
  recommendedHeight: string;
}

interface CategoryRow {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  bannerUrl: string | null;
  sizeChartImageUrl: string | null;
  sizeChartJson: CategorySizeChartRow[] | null;
  displayOrder: number;
  isPublished: boolean;
}

const EMPTY_ROW = (): CategorySizeChartRow => ({
  size: '',
  widthInches: '',
  lengthInches: '',
  recommendedWeight: '',
  recommendedHeight: '',
});

export function CategoriesPage() {
  const [rows, setRows] = useState<CategoryRow[]>([]);
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [bannerUrl, setBannerUrl] = useState('');
  const [sizeChartImageUrl, setSizeChartImageUrl] = useState('');
  const [sizeChartRows, setSizeChartRows] = useState<CategorySizeChartRow[]>([]);
  const [displayOrder, setDisplayOrder] = useState(0);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const data = await adminFetch<CategoryRow[]>('/admin/categories');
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
    setImageUrl('');
    setBannerUrl('');
    setSizeChartImageUrl('');
    setSizeChartRows([]);
    setDisplayOrder(rows.length);
    setShowModal(true);
  };

  const openEdit = (cat: CategoryRow) => {
    setEditingId(cat.id);
    setName(cat.name);
    setSlug(cat.slug);
    setDescription(cat.description || '');
    setImageUrl(cat.imageUrl || '');
    setBannerUrl(cat.bannerUrl || '');
    setSizeChartImageUrl(cat.sizeChartImageUrl || '');
    setSizeChartRows(Array.isArray(cat.sizeChartJson) ? cat.sizeChartJson : []);
    setDisplayOrder(cat.displayOrder ?? 0);
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const cleanRows = sizeChartRows.filter(
        (r) =>
          r.size.trim() ||
          r.widthInches.trim() ||
          r.lengthInches.trim() ||
          r.recommendedWeight.trim() ||
          r.recommendedHeight.trim()
      );
      const payload = {
        name: name.trim(),
        slug: (slug || name).trim().toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        description: description.trim() || null,
        imageUrl: imageUrl.trim() || null,
        bannerUrl: bannerUrl.trim() || null,
        sizeChartImageUrl: sizeChartImageUrl.trim() || null,
        sizeChartJson: cleanRows.length > 0 ? cleanRows : null,
        displayOrder: Number(displayOrder) || 0,
      };
      if (editingId) {
        await adminFetch(`/admin/categories/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        await adminFetch('/admin/categories', {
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

  const handleToggle = async (cat: CategoryRow) => {
    await adminFetch(`/admin/categories/${cat.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isPublished: !cat.isPublished }),
    });
    load();
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this category?')) return;
    await adminFetch(`/admin/categories/${id}`, { method: 'DELETE' });
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Categories &amp; Size Charts</h1>
          <p className="text-xs text-gray-500">
            Configure category images, display order, measurement diagrams, and size recommendations.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search categories..."
            className="border border-gray-300 bg-white px-3 py-1.5 text-sm"
          />
          <button
            type="button"
            onClick={openCreate}
            className="bg-terracotta px-4 py-2 text-xs font-semibold uppercase tracking-wider text-ivory"
          >
            + Add Category
          </button>
        </div>
      </div>

      <div className="overflow-x-auto border bg-white">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b bg-gray-50 text-xs uppercase text-gray-500">
              <th className="p-3">Image</th>
              <th className="p-3">Name</th>
              <th className="p-3">Slug</th>
              <th className="p-3">Order</th>
              <th className="p-3">Size Chart</th>
              <th className="p-3">Visibility</th>
              <th className="p-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows
              .filter((r) => {
                const q = search.trim().toLowerCase();
                if (!q) return true;
                return r.name.toLowerCase().includes(q) || r.slug.toLowerCase().includes(q);
              })
              .map((cat) => (
                <tr key={cat.id} className="border-b last:border-0">
                  <td className="p-3">
                    {cat.imageUrl ? (
                      <img src={cat.imageUrl} alt={cat.name} className="h-10 w-10 object-cover bg-stone" />
                    ) : (
                      <span className="text-xs text-gray-400">No image</span>
                    )}
                  </td>
                  <td className="p-3 font-medium">{cat.name}</td>
                  <td className="p-3 text-xs text-gray-500">{cat.slug}</td>
                  <td className="p-3">{cat.displayOrder}</td>
                  <td className="p-3 text-xs">
                    {Array.isArray(cat.sizeChartJson) && cat.sizeChartJson.length > 0 ? (
                      <span className="rounded bg-emerald-50 px-2 py-0.5 font-medium text-emerald-800">
                        {cat.sizeChartJson.length} sizes{cat.sizeChartImageUrl ? ' + diagram' : ''}
                      </span>
                    ) : cat.sizeChartImageUrl ? (
                      <span className="rounded bg-blue-50 px-2 py-0.5 font-medium text-blue-800">
                        Diagram only
                      </span>
                    ) : (
                      <span className="text-gray-400">Not set</span>
                    )}
                  </td>
                  <td className="p-3">
                    <button
                      type="button"
                      onClick={() => handleToggle(cat)}
                      className={`px-2 py-0.5 text-xs font-semibold uppercase ${
                        cat.isPublished ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      {cat.isPublished ? 'Active' : 'Hidden'}
                    </button>
                  </td>
                  <td className="p-3">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => openEdit(cat)}
                        className="text-xs font-semibold text-terracotta hover:underline"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(cat.id)}
                        className="text-xs text-red-600 hover:underline"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto bg-white p-6">
            <div className="flex items-center justify-between border-b pb-3">
              <h2 className="text-lg font-semibold">
                {editingId ? 'Edit Category & Size Chart' : 'New Category'}
              </h2>
              <button type="button" onClick={() => setShowModal(false)} className="text-xs text-gray-500">
                Close
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-5 text-sm">
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold uppercase">Category Name *</label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="mt-1 w-full border px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase">Slug *</label>
                  <input
                    required
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    className="mt-1 w-full border px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase">Display Order</label>
                  <input
                    type="number"
                    value={displayOrder}
                    onChange={(e) => setDisplayOrder(Number(e.target.value))}
                    className="mt-1 w-full border px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase">Description</label>
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="mt-1 w-full border px-3 py-2 text-sm"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <ImageUploader
                  label="Category Image"
                  recommendedSize="900 × 1200 px"
                  value={imageUrl}
                  onChange={setImageUrl}
                />
                <ImageUploader
                  label="Category Banner Image"
                  recommendedSize="1800 × 500 px"
                  value={bannerUrl}
                  onChange={setBannerUrl}
                />
                <ImageUploader
                  label="Size Chart Diagram Image"
                  recommendedSize="Measurement Guide Image"
                  value={sizeChartImageUrl}
                  onChange={setSizeChartImageUrl}
                />
              </div>

              <div className="space-y-3 border-t pt-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-charcoal">
                      Category Size Chart (Shown on Product Detail when Size Selected)
                    </h3>
                    <p className="text-[11px] text-gray-500">
                      Add rows for each size (e.g. M, L, XL) with Width, Length, Recommended Weight &amp; Height.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSizeChartRows((prev) => [...prev, EMPTY_ROW()])}
                    className="border border-terracotta px-3 py-1 text-xs font-semibold text-terracotta hover:bg-terracotta hover:text-ivory"
                  >
                    + Add Size Row
                  </button>
                </div>

                {sizeChartRows.length > 0 && (
                  <div className="space-y-2">
                    <div className="grid grid-cols-[70px_1fr_1fr_1.2fr_1.2fr_44px] gap-2 text-[10px] font-semibold uppercase text-gray-500">
                      <span>Size</span>
                      <span>Width (W) in</span>
                      <span>Length (L) in</span>
                      <span>Rec. Weight (kg)</span>
                      <span>Rec. Height (ft/in)</span>
                      <span></span>
                    </div>
                    {sizeChartRows.map((row, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-[70px_1fr_1fr_1.2fr_1.2fr_44px] items-center gap-2"
                      >
                        <input
                          placeholder="M"
                          value={row.size}
                          onChange={(e) =>
                            setSizeChartRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, size: e.target.value } : r))
                            )
                          }
                          className="border px-2 py-1.5 text-xs font-semibold uppercase"
                        />
                        <input
                          placeholder="22"
                          value={row.widthInches}
                          onChange={(e) =>
                            setSizeChartRows((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, widthInches: e.target.value } : r
                              )
                            )
                          }
                          className="border px-2 py-1.5 text-xs"
                        />
                        <input
                          placeholder="25"
                          value={row.lengthInches}
                          onChange={(e) =>
                            setSizeChartRows((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, lengthInches: e.target.value } : r
                              )
                            )
                          }
                          className="border px-2 py-1.5 text-xs"
                        />
                        <input
                          placeholder="40 - 60 kg"
                          value={row.recommendedWeight}
                          onChange={(e) =>
                            setSizeChartRows((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, recommendedWeight: e.target.value } : r
                              )
                            )
                          }
                          className="border px-2 py-1.5 text-xs"
                        />
                        <input
                          placeholder={`4'11" - 5'4"`}
                          value={row.recommendedHeight}
                          onChange={(e) =>
                            setSizeChartRows((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, recommendedHeight: e.target.value } : r
                              )
                            )
                          }
                          className="border px-2 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setSizeChartRows((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-xs text-red-600 hover:underline"
                        >
                          Del
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full bg-terracotta py-2.5 text-xs font-semibold uppercase tracking-wider text-ivory disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Category'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

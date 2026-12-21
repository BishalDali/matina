import React, { useEffect, useState, useCallback } from 'react';
import { ArrowLeft, ArrowRight, Edit2, Star, Trash2, Upload, X } from 'lucide-react';
import { formatNPR, calculateDiscountPercent } from '@matina/shared';
import { adminFetch } from '../lib/api';
import { ImageUploader } from '../components/ImageUploader';
import { ColorPresetPicker } from '../components/ColorPresetPicker';

interface ProductRow {
  id: string;
  name: string;
  slug: string;
  skuPrefix: string;
  shortDescription: string | null;
  fullDescription: string | null;
  fabricCare: string | null;
  basePriceNpr: number;
  isFeatured: boolean;
  status: 'draft' | 'published' | 'archived';
  category: { id: string; name: string };
  collections: Array<{ collection: { id: string; name: string } }>;
  images: Array<{ id: string; url: string; imageType: string; colourName?: string | null }>;
  variants: Array<{
    id: string;
    sku: string;
    colourName: string;
    colourHex: string;
    size: string;
    blankStock?: { availableQty: number } | null;
    inventory: { availableQty: number } | null;
  }>;
  offers: Array<{ id: string; offerPriceNpr: number; isActive: boolean }>;
  productTypes?: Array<{
    productTypeId: string;
    priceNpr: number;
    fabricCare?: string | null;
    productType: { id: string; name: string };
  }>;
}

export function ProductsPage() {
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [collections, setCollections] = useState<Array<{ id: string; name: string }>>([]);
  const [allProductTypes, setAllProductTypes] = useState<
    Array<{ id: string; name: string; isActive: boolean }>
  >([]);
  const [selectedProductTypes, setSelectedProductTypes] = useState<
    Array<{ productTypeId: string; priceNpr: number; fabricCare: string }>
  >([]);
  const [showModal, setShowModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductRow | null>(null);
  const [search, setSearch] = useState('');

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [skuPrefix, setSkuPrefix] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [selectedCollections, setSelectedCollections] = useState<string[]>([]);
  const [basePriceNpr, setBasePriceNpr] = useState(2999);
  const [offerPriceNpr, setOfferPriceNpr] = useState<number | ''>('');
  const [shortDescription, setShortDescription] = useState('');
  const [fullDescription, setFullDescription] = useState('');
  const [fabricCare, setFabricCare] = useState('');
  const [isFeatured, setIsFeatured] = useState(false);
  const [displayImage, setDisplayImage] = useState('');
  const [displayColour, setDisplayColour] = useState('');
  const [hoverImage, setHoverImage] = useState('');
  const [hoverColour, setHoverColour] = useState('');
  const [sideImage, setSideImage] = useState('');
  const [sideColour, setSideColour] = useState('');
  const [galleryImages, setGalleryImages] = useState<Array<{ url: string; colourName: string }>>([]);
  const [uploadingGallery, setUploadingGallery] = useState(false);

  // New variant fields (for initial create or adding variant while editing)
  const [variantColour, setVariantColour] = useState('Charcoal Black');
  const [variantColourHex, setVariantColourHex] = useState('#1C1917');
  const [variantSize, setVariantSize] = useState('L');
  const [initialQty, setInitialQty] = useState(10);

  const load = useCallback(async () => {
    const [p, c, cols, pts] = await Promise.all([
      adminFetch<ProductRow[]>('/admin/products'),
      adminFetch<Array<{ id: string; name: string }>>('/admin/categories'),
      adminFetch<Array<{ id: string; name: string }>>('/admin/collections'),
      adminFetch<Array<{ id: string; name: string; isActive: boolean }>>('/admin/product-types').catch(
        () => []
      ),
    ]);
    setProducts(p);
    setCategories(c);
    setCollections(cols);
    setAllProductTypes(pts.filter((pt) => pt.isActive));
    if (c[0] && !categoryId) setCategoryId(c[0].id);
  }, [categoryId]);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditingProduct(null);
    setName('');
    setSlug('');
    setSkuPrefix('');
    setCategoryId(categories[0]?.id || '');
    setSelectedCollections([]);
    setSelectedProductTypes([]);
    setBasePriceNpr(2999);
    setOfferPriceNpr('');
    setShortDescription('');
    setFullDescription('');
    setFabricCare('');
    setIsFeatured(false);
    setDisplayImage('');
    setDisplayColour('');
    setHoverImage('');
    setHoverColour('');
    setSideImage('');
    setSideColour('');
    setGalleryImages([]);
    setShowModal(true);
  };

  const openEdit = (p: ProductRow) => {
    setEditingProduct(p);
    setName(p.name);
    setSlug(p.slug);
    setSkuPrefix(p.skuPrefix);
    setCategoryId(p.category.id);
    setSelectedCollections(p.collections.map((c) => c.collection.id));
    setSelectedProductTypes(
      (p.productTypes || []).map((pt) => ({
        productTypeId: pt.productTypeId,
        priceNpr: pt.priceNpr,
        fabricCare: pt.fabricCare || '',
      }))
    );
    setBasePriceNpr(p.basePriceNpr);
    const activeOffer = p.offers.find((o) => o.isActive);
    setOfferPriceNpr(activeOffer ? activeOffer.offerPriceNpr : '');
    setShortDescription(p.shortDescription || '');
    setFullDescription(p.fullDescription || '');
    setFabricCare(p.fabricCare || '');
    setIsFeatured(Boolean(p.isFeatured));
    const nonSide = p.images.filter((i) => i.imageType !== 'side');
    const frontImg = nonSide.find((i) => i.imageType === 'front') ?? nonSide[0];
    const backImg =
      nonSide.find((i) => i.imageType === 'back' && i.id !== frontImg?.id) ??
      (nonSide.length > 1 ? nonSide[1] : undefined);
    const sideImg = p.images.find((i) => i.imageType === 'side');
    const restImgs = nonSide
      .filter((i) => i.id !== frontImg?.id && i.id !== backImg?.id)
      .map((i) => ({ url: i.url, colourName: i.colourName || '' }));
    setDisplayImage(frontImg?.url || '');
    setDisplayColour(frontImg?.colourName || '');
    setHoverImage(backImg?.url || '');
    setHoverColour(backImg?.colourName || '');
    setSideImage(sideImg?.url || '');
    setSideColour(sideImg?.colourName || '');
    setGalleryImages(restImgs);
    setShowModal(true);
  };

  const handleMultiGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploadingGallery(true);
    try {
      const uploadedUrls = await Promise.all(
        files.map(async (file) => {
          const fd = new FormData();
          fd.append('file', file);
          const res = await adminFetch<{ url: string }>('/admin/uploads', {
            method: 'POST',
            body: fd,
          });
          return res.url;
        })
      );
      setGalleryImages((prev) => [
        ...prev.filter((g) => Boolean(g.url)),
        ...uploadedUrls.map((url) => ({ url, colourName: '' })),
      ]);
    } finally {
      setUploadingGallery(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const validImages: Array<{
      url: string;
      altText: string;
      colourName: string | null;
      imageType: 'front' | 'back' | 'side' | 'lifestyle';
      displayOrder: number;
    }> = [];
    if (displayImage) {
      validImages.push({
        url: displayImage,
        altText: name,
        colourName: displayColour || null,
        imageType: 'front',
        displayOrder: validImages.length,
      });
    }
    if (hoverImage) {
      validImages.push({
        url: hoverImage,
        altText: name,
        colourName: hoverColour || null,
        imageType: 'back',
        displayOrder: validImages.length,
      });
    }
    if (sideImage) {
      validImages.push({
        url: sideImage,
        altText: name,
        colourName: sideColour || null,
        imageType: 'side',
        displayOrder: validImages.length,
      });
    }
    for (const item of galleryImages.filter((g) => Boolean(g.url))) {
      validImages.push({
        url: item.url,
        altText: name,
        colourName: item.colourName || null,
        imageType: 'lifestyle',
        displayOrder: validImages.length,
      });
    }

    if (editingProduct) {
      await adminFetch(`/admin/products/${editingProduct.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name,
          slug: slug || name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
          skuPrefix,
          categoryId,
          collectionIds: selectedCollections,
          shortDescription,
          fullDescription,
          fabricCare,
          isFeatured,
          basePriceNpr: Number(basePriceNpr),
          images: validImages,
          productTypes: selectedProductTypes,
        }),
      });
    } else {
      const created = await adminFetch<{ id: string }>('/admin/products', {
        method: 'POST',
        body: JSON.stringify({
          name,
          slug: slug || name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
          skuPrefix,
          categoryId,
          collectionIds: selectedCollections,
          shortDescription,
          fullDescription,
          fabricCare,
          isFeatured,
          basePriceNpr: Number(basePriceNpr),
          status: 'published',
          images: validImages,
          productTypes: selectedProductTypes,
        }),
      });

      if (offerPriceNpr && Number(offerPriceNpr) > 0 && Number(offerPriceNpr) < Number(basePriceNpr)) {
        await adminFetch('/admin/offers', {
          method: 'POST',
          body: JSON.stringify({
            productId: created.id,
            offerPriceNpr: Number(offerPriceNpr),
            isActive: true,
          }),
        });
      }
    }

    setShowModal(false);
    load();
  };

  const handleAddVariant = async () => {
    if (!editingProduct) return;
    await adminFetch(`/admin/products/${editingProduct.id}/variants`, {
      method: 'POST',
      body: JSON.stringify({
        colourName: variantColour,
        colourHex: variantColourHex,
        size: variantSize,
        sku: `${skuPrefix}-${variantColour.slice(0, 3)}-${variantSize}`.toUpperCase(),
        initialQty: Number(initialQty),
      }),
    });
    const refreshed = await adminFetch<ProductRow[]>('/admin/products');
    setProducts(refreshed);
    const updated = refreshed.find((p) => p.id === editingProduct.id);
    if (updated) setEditingProduct(updated);
  };

  const handleDelete = async (id: string) => {
    await adminFetch(`/admin/products/${id}`, { method: 'DELETE' });
    load();
  };

  const toggleStatus = async (p: ProductRow) => {
    const next = p.status === 'published' ? 'draft' : 'published';
    await adminFetch(`/admin/products/${p.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: next }),
    });
    load();
  };

  const toggleFeatured = async (p: ProductRow) => {
    await adminFetch(`/admin/products/${p.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isFeatured: !p.isFeatured }),
    });
    load();
  };

  const toggleCollection = (id: string) => {
    setSelectedCollections((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]
    );
  };

  const primaryImage =
    displayImage || hoverImage || galleryImages.find((g) => Boolean(g.url))?.url || '';
  const availableColours = Array.from(
    new Set(
      [
        ...(editingProduct?.variants.map((v) => v.colourName) || []),
        variantColour,
        displayColour,
        hoverColour,
        sideColour,
        ...galleryImages.map((g) => g.colourName),
      ].filter(Boolean)
    )
  );
  const hasOffer = Boolean(offerPriceNpr && Number(offerPriceNpr) < Number(basePriceNpr));
  const discountPct = hasOffer
    ? calculateDiscountPercent(Number(basePriceNpr), Number(offerPriceNpr))
    : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Products</h1>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search product, SKU, category..."
            className="border border-gray-300 bg-white px-3 py-1.5 text-sm"
          />
          <button
            type="button"
            onClick={openCreate}
            className="bg-terracotta px-4 py-2 text-xs font-semibold uppercase tracking-wider text-ivory"
          >
            + Add Product
          </button>
        </div>
      </div>

      <div className="overflow-x-auto border bg-white">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b bg-gray-50 text-xs uppercase text-gray-500">
              <th className="p-3">Product</th>
              <th className="p-3">SKU</th>
              <th className="p-3">Category</th>
              <th className="p-3">Price</th>
              <th className="p-3">Variants / Stock</th>
              <th className="p-3">Featured</th>
              <th className="p-3">Status</th>
              <th className="p-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {products
              .filter((p) => {
                const q = search.trim().toLowerCase();
                if (!q) return true;
                return (
                  p.name.toLowerCase().includes(q) ||
                  p.skuPrefix.toLowerCase().includes(q) ||
                  p.category.name.toLowerCase().includes(q) ||
                  p.status.toLowerCase().includes(q)
                );
              })
              .map((p) => {
              const totalStock = p.variants.reduce(
                (s, v) => s + (v.blankStock?.availableQty ?? v.inventory?.availableQty ?? 0),
                0
              );
              return (
                <tr key={p.id} className="border-b last:border-0">
                  <td className="flex items-center gap-3 p-3 font-medium">
                    {p.images[0]?.url && (
                      <img src={p.images[0].url} alt={p.name} className="h-10 w-8 object-cover bg-stone" />
                    )}
                    {p.name}
                  </td>
                  <td className="p-3 text-xs text-gray-500">{p.skuPrefix}</td>
                  <td className="p-3">{p.category.name}</td>
                  <td className="p-3">{formatNPR(p.basePriceNpr)}</td>
                  <td className="p-3 text-xs">{p.variants.length} variants ({totalStock} units)</td>
                  <td className="p-3">
                    <button
                      type="button"
                      onClick={() => toggleFeatured(p)}
                      title={p.isFeatured ? 'Remove from Hero Rail & Featured' : 'Feature on Hero Rail & Homepage'}
                      className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium transition ${
                        p.isFeatured
                          ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                          : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                      }`}
                    >
                      <Star className={`h-3.5 w-3.5 ${p.isFeatured ? 'fill-amber-500 text-amber-600' : ''}`} />
                      {p.isFeatured ? 'Featured' : 'Standard'}
                    </button>
                  </td>
                  <td className="p-3">
                    <button
                      type="button"
                      onClick={() => toggleStatus(p)}
                      className={`px-2 py-0.5 text-xs uppercase ${
                        p.status === 'published' ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-700'
                      }`}
                    >
                      {p.status}
                    </button>
                  </td>
                  <td className="p-3">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => openEdit(p)}
                        className="flex items-center gap-1 text-xs font-medium text-charcoal hover:text-terracotta"
                      >
                        <Edit2 className="h-3.5 w-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(p.id)}
                        className="flex items-center gap-1 text-xs text-red-600 hover:underline"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[92vh] w-full max-w-5xl overflow-y-auto bg-white p-6 shadow-xl">
            <div className="flex justify-between border-b pb-3">
              <h2 className="text-lg font-semibold">
                {editingProduct ? `Edit Product — ${editingProduct.name}` : 'New Product & Live Card Preview'}
              </h2>
              <button type="button" onClick={() => setShowModal(false)} className="text-xs">Close</button>
            </div>

            <div className="mt-5 grid gap-8 lg:grid-cols-3">
              <form onSubmit={handleSave} className="space-y-4 lg:col-span-2">
                <div className="grid grid-cols-2 gap-3">
                  <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Product Name" className="border px-3 py-2 text-sm" />
                  <input value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="Slug (auto if blank)" className="border px-3 py-2 text-sm" />
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <input required value={skuPrefix} onChange={(e) => setSkuPrefix(e.target.value)} placeholder="SKU Prefix" className="border px-3 py-2 text-sm" />
                  <input type="number" required value={basePriceNpr} onChange={(e) => setBasePriceNpr(Number(e.target.value))} placeholder="Regular Price" className="border px-3 py-2 text-sm" />
                  {!editingProduct && (
                    <input type="number" value={offerPriceNpr} onChange={(e) => setOfferPriceNpr(e.target.value ? Number(e.target.value) : '')} placeholder="Offer Price (opt)" className="border px-3 py-2 text-sm" />
                  )}
                </div>

                <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="w-full border px-3 py-2 text-sm">
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>

                <div>
                  <p className="mb-1.5 text-xs font-semibold uppercase">Collections</p>
                  <div className="flex flex-wrap gap-2">
                    {collections.map((col) => (
                      <label key={col.id} className="flex items-center gap-1.5 border px-2.5 py-1 text-xs">
                        <input
                          type="checkbox"
                          checked={selectedCollections.includes(col.id)}
                          onChange={() => toggleCollection(col.id)}
                        />
                        {col.name}
                      </label>
                    ))}
                  </div>
                </div>

                <textarea rows={2} value={shortDescription} onChange={(e) => setShortDescription(e.target.value)} placeholder="Short description..." className="w-full border px-3 py-2 text-sm" />
                <textarea rows={2} value={fullDescription} onChange={(e) => setFullDescription(e.target.value)} placeholder="Full description..." className="w-full border px-3 py-2 text-sm" />
                <input value={fabricCare} onChange={(e) => setFabricCare(e.target.value)} placeholder="Fabric & care details..." className="w-full border px-3 py-2 text-sm" />

                <label className="flex cursor-pointer items-center gap-2.5 border border-amber-200 bg-amber-50/50 px-3 py-2.5 text-xs font-medium text-charcoal">
                  <input
                    type="checkbox"
                    checked={isFeatured}
                    onChange={(e) => setIsFeatured(e.target.checked)}
                    className="accent-terracotta"
                  />
                  <Star className={`h-3.5 w-3.5 ${isFeatured ? 'fill-amber-500 text-amber-600' : 'text-gray-400'}`} />
                  Feature this product (shown on Interactive Hero Rail &amp; Featured Products)
                </label>

                {isFeatured && (
                  <div className="border border-amber-200 bg-amber-50/25 p-3">
                    <ImageUploader
                      label="Side View Image (For 3D Hero Rail)"
                      recommendedSize="Transparent PNG side-profile (200 × 310 px / 2:3)"
                      value={sideImage}
                      onChange={setSideImage}
                    />
                    <p className="mt-1 text-[11px] text-gray-500">
                      Shown while hanging sideways on the rail before turning forward on hover for a realistic 3D effect.
                    </p>
                  </div>
                )}

                <div className="space-y-2 border-t pt-3">
                  <div>
                    <p className="text-xs font-semibold uppercase">Product Types &amp; Prices (Optional)</p>
                    <p className="text-[11px] text-gray-500">
                      Select multiple product types (e.g. Regular Fit, Oversized) and set each price. Storefront lists show the cheapest price.
                    </p>
                  </div>
                  {allProductTypes.length === 0 ? (
                    <p className="text-xs text-gray-400">
                      No product types created yet. Add them under Product Types in the sidebar.
                    </p>
                  ) : (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {allProductTypes.map((pt) => {
                        const existing = selectedProductTypes.find(
                          (s) => s.productTypeId === pt.id
                        );
                        return (
                          <div
                            key={pt.id}
                            className={`space-y-2 border px-3 py-2 text-xs ${
                              existing ? 'border-terracotta bg-terracotta/5' : 'border-gray-200'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <label className="flex cursor-pointer items-center gap-2 font-medium">
                                <input
                                  type="checkbox"
                                  checked={Boolean(existing)}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      setSelectedProductTypes((prev) => [
                                        ...prev,
                                        {
                                          productTypeId: pt.id,
                                          priceNpr: Number(basePriceNpr) || 0,
                                          fabricCare: '',
                                        },
                                      ]);
                                    } else {
                                      setSelectedProductTypes((prev) =>
                                        prev.filter((s) => s.productTypeId !== pt.id)
                                      );
                                    }
                                  }}
                                />
                                <span>{pt.name}</span>
                              </label>
                              {existing && (
                                <input
                                  type="number"
                                  min={0}
                                  value={existing.priceNpr}
                                  onChange={(e) =>
                                    setSelectedProductTypes((prev) =>
                                      prev.map((s) =>
                                        s.productTypeId === pt.id
                                          ? { ...s, priceNpr: Number(e.target.value) || 0 }
                                          : s
                                      )
                                    )
                                  }
                                  placeholder="Price (NPR)"
                                  className="w-28 border bg-white px-2 py-1 text-xs"
                                />
                              )}
                            </div>
                            {existing && (
                              <input
                                value={existing.fabricCare}
                                onChange={(e) =>
                                  setSelectedProductTypes((prev) =>
                                    prev.map((s) =>
                                      s.productTypeId === pt.id
                                        ? { ...s, fabricCare: e.target.value }
                                        : s
                                    )
                                  )
                                }
                                placeholder={`Fabric & care for ${pt.name} (optional)...`}
                                className="w-full border bg-white px-2 py-1 text-xs"
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="space-y-4 border-t pt-3">
                  <div>
                    <p className="text-xs font-semibold uppercase">Cover Images (Card Display & Hover)</p>
                    <p className="text-[11px] text-gray-500">
                      Display image shows by default on product cards; Hover image switches smoothly on hover.
                    </p>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <ImageUploader
                        label="Display Cover Image"
                        recommendedSize="900 × 1200 px (3:4)"
                        value={displayImage}
                        onChange={setDisplayImage}
                      />
                      <select
                        value={displayColour}
                        onChange={(e) => setDisplayColour(e.target.value)}
                        className="w-full border px-2.5 py-1.5 text-xs"
                      >
                        <option value="">Link to Colour: All Colours</option>
                        {availableColours.map((c) => (
                          <option key={c} value={c}>
                            Colour: {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <ImageUploader
                        label="Hover Cover Image"
                        recommendedSize="900 × 1200 px (3:4)"
                        value={hoverImage}
                        onChange={setHoverImage}
                      />
                      <select
                        value={hoverColour}
                        onChange={(e) => setHoverColour(e.target.value)}
                        className="w-full border px-2.5 py-1.5 text-xs"
                      >
                        <option value="">Link to Colour: All Colours</option>
                        {availableColours.map((c) => (
                          <option key={c} value={c}>
                            Colour: {c}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="space-y-2.5 border-t pt-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-xs font-semibold uppercase">Additional Detail Images</span>
                        <p className="text-[11px] text-gray-500">
                          Shown in the product detail page gallery alongside the cover images.
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <label className="inline-flex cursor-pointer items-center gap-1.5 border border-charcoal px-2.5 py-1 text-xs font-semibold hover:bg-stone">
                          <Upload className="h-3.5 w-3.5" />
                          {uploadingGallery ? 'Uploading...' : 'Upload Multiple'}
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            disabled={uploadingGallery}
                            onChange={handleMultiGalleryUpload}
                            className="hidden"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            setGalleryImages((prev) => [...prev, { url: '', colourName: '' }])
                          }
                          className="text-xs font-semibold text-terracotta hover:underline"
                        >
                          + Add Slot
                        </button>
                      </div>
                    </div>

                    {galleryImages.length > 0 && (
                      <div className="grid gap-3 sm:grid-cols-2">
                        {galleryImages.map((imgItem, idx) => (
                          <div key={idx} className="relative space-y-2 border border-stone p-2">
                            <div className="mb-1.5 flex items-center justify-between">
                              <span className="text-[11px] font-semibold uppercase text-charcoal/70">
                                Gallery #{idx + 1}
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => {
                                    const copy = [...galleryImages];
                                    [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
                                    setGalleryImages(copy);
                                  }}
                                  className="p-1 text-charcoal/60 hover:text-charcoal disabled:opacity-30"
                                  title="Move earlier"
                                >
                                  <ArrowLeft className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === galleryImages.length - 1}
                                  onClick={() => {
                                    const copy = [...galleryImages];
                                    [copy[idx + 1], copy[idx]] = [copy[idx], copy[idx + 1]];
                                    setGalleryImages(copy);
                                  }}
                                  className="p-1 text-charcoal/60 hover:text-charcoal disabled:opacity-30"
                                  title="Move later"
                                >
                                  <ArrowRight className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setGalleryImages((prev) => prev.filter((_, i) => i !== idx))
                                  }
                                  className="p-1 text-red-600 hover:text-red-800"
                                  title="Remove image"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                            <ImageUploader
                              label=""
                              value={imgItem.url}
                              onChange={(url) => {
                                const copy = [...galleryImages];
                                copy[idx] = { ...copy[idx], url };
                                setGalleryImages(copy);
                              }}
                            />
                            <select
                              value={imgItem.colourName}
                              onChange={(e) => {
                                const copy = [...galleryImages];
                                copy[idx] = { ...copy[idx], colourName: e.target.value };
                                setGalleryImages(copy);
                              }}
                              className="w-full border px-2.5 py-1.5 text-xs"
                            >
                              <option value="">Link to Colour: All Colours</option>
                              {availableColours.map((c) => (
                                <option key={c} value={c}>
                                  Colour: {c}
                                </option>
                              ))}
                            </select>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {editingProduct ? (
                  <div className="space-y-2 border-t pt-3">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold uppercase">Synced Variants (Shared Blank Stock)</p>
                      <span className="text-[11px] text-gray-500">Managed in Inventory / Stock</span>
                    </div>
                    <div className="max-h-40 space-y-1 overflow-y-auto text-xs">
                      {editingProduct.variants.map((v) => (
                        <div key={v.id} className="flex items-center justify-between border bg-stone/30 px-2.5 py-1">
                          <span className="flex items-center gap-2">
                            <span
                              className="inline-block h-3 w-3 rounded-full border border-charcoal/20"
                              style={{ backgroundColor: v.colourHex || '#1C1917' }}
                            />
                            {v.colourName} / {v.size} ({v.sku})
                          </span>
                          <span>
                            Blank Stock: {v.blankStock?.availableQty ?? v.inventory?.availableQty ?? 0}
                          </span>
                        </div>
                      ))}
                      {editingProduct.variants.length === 0 && (
                        <p className="text-xs text-amber-700">
                          No blank stock pools exist for this category yet. Add colours &amp; sizes in Inventory / Stock.
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="border-t pt-3 text-xs text-gray-600">
                    <p className="font-semibold uppercase text-charcoal">
                      Automatic Colour &amp; Size Sync
                    </p>
                    <p className="mt-1">
                      This design will automatically inherit all active common colours &amp; sizes from the selected category&apos;s shared Blank Stock pool.
                    </p>
                  </div>
                )}

                <button type="submit" className="w-full bg-terracotta py-2.5 text-xs font-semibold uppercase text-ivory">
                  {editingProduct ? 'Update Product' : 'Save Product'}
                </button>
              </form>

              {/* Live Product Card Preview */}
              <div className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                  Live Storefront Card Preview
                </p>
                <div className="group border bg-ivory p-4">
                  <div className={`relative aspect-[3/4] w-full overflow-hidden ${primaryImage ? '' : 'bg-stone'}`}>
                    {primaryImage ? (
                      <>
                        <img
                          src={primaryImage}
                          alt="Preview"
                          className={`h-full w-full object-cover transition-all duration-700 ease-out ${
                            hoverImage && hoverImage !== primaryImage
                              ? 'group-hover:scale-105 group-hover:opacity-0'
                              : 'group-hover:scale-105'
                          }`}
                        />
                        {hoverImage && hoverImage !== primaryImage && (
                          <img
                            src={hoverImage}
                            alt="Hover Preview"
                            className="absolute inset-0 h-full w-full scale-105 object-cover opacity-0 transition-all duration-700 ease-out group-hover:scale-100 group-hover:opacity-100"
                          />
                        )}
                      </>
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs text-gray-400">
                        Upload image to preview
                      </div>
                    )}
                    {hasOffer && discountPct > 0 && (
                      <span className="absolute left-2 top-2 bg-terracotta px-2 py-0.5 text-[10px] font-semibold text-ivory">
                        {discountPct}% OFF
                      </span>
                    )}
                  </div>
                  {hoverImage && hoverImage !== primaryImage && (
                    <p className="mt-1.5 text-[10px] text-gray-400">Hover card to preview hover image</p>
                  )}
                  <div className="mt-3 space-y-1">
                    <p className="text-[10px] uppercase tracking-wider text-gray-500">
                      {categories.find((c) => c.id === categoryId)?.name || 'Category'}
                    </p>
                    <p className="font-serif text-lg text-charcoal">{name || 'Product Name'}</p>
                    <div className="flex items-center gap-2 text-sm">
                      <span className="font-semibold">
                        {formatNPR(hasOffer ? Number(offerPriceNpr) : Number(basePriceNpr))}
                      </span>
                      {hasOffer && (
                        <span className="text-xs text-gray-400 line-through">
                          {formatNPR(Number(basePriceNpr))}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Maximize2, X } from 'lucide-react';
import { formatNPR } from '@matina/shared';
import { useCart } from './CartContext';
import { ProductCard, ProductCardProps } from './ProductCard';

interface Variant {
  id: string;
  colourName: string;
  colourHex: string;
  size: string;
  sku: string;
  availableQty: number;
  stockState: 'in_stock' | 'low_stock' | 'out_of_stock';
  stockByType?: Record<
    string,
    { availableQty: number; stockState: 'in_stock' | 'low_stock' | 'out_of_stock' }
  >;
  regularPriceNpr: number;
  effectivePriceNpr: number;
  discountPercent: number;
  hasActiveOffer: boolean;
}

export interface CategorySizeChartRow {
  size: string;
  widthInches: string;
  lengthInches: string;
}

export interface ProductDetailData {
  id: string;
  name: string;
  slug: string;
  skuPrefix: string;
  shortDescription: string | null;
  fullDescription: string | null;
  fabricCare: string | null;
  sizeGuide: { unit?: string; rows?: Array<{ size: string; chest: string; length: string }> } | null;
  badges: string[];
  category: {
    name: string;
    slug: string;
    sizeChartImageUrl?: string | null;
    sizeChartJson?: CategorySizeChartRow[] | null;
  };
  collections: Array<{ name: string; slug: string }>;
  images: Array<{ id: string; url: string; altText: string | null; colourName?: string | null }>;
  productTypes?: Array<{
    id: string;
    name: string;
    slug: string;
    priceNpr: number;
    fabricCare?: string | null;
  }>;
  regularPriceNpr: number;
  effectivePriceNpr: number;
  discountPercent: number;
  hasActiveOffer: boolean;
  variants: Variant[];
  relatedProducts: ProductCardProps[];
}

export function ProductDetailClient({ product }: { product: ProductDetailData }) {
  const { addToCart, loading } = useCart();
  const [activeIndex, setActiveIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const colours = useMemo(() => {
    const map = new Map<string, string>();
    for (const v of product.variants) map.set(v.colourName, v.colourHex);
    return Array.from(map.entries()).map(([name, hex]) => ({ name, hex }));
  }, [product.variants]);

  const [selectedColour, setSelectedColour] = useState(colours[0]?.name || '');
  const productTypes = product.productTypes || [];
  const [selectedProductTypeId, setSelectedProductTypeId] = useState(productTypes[0]?.id || '');
  const selectedProductType = productTypes.find((pt) => pt.id === selectedProductTypeId) ?? null;

  const visibleImages = useMemo(() => {
    if (!selectedColour) return product.images;
    const matched = product.images.filter(
      (img) => img.colourName && img.colourName.toLowerCase() === selectedColour.toLowerCase()
    );
    return matched.length > 0 ? matched : product.images;
  }, [product.images, selectedColour]);

  const safeIndex = activeIndex < visibleImages.length ? activeIndex : 0;
  const activeImg = visibleImages[safeIndex] ?? visibleImages[0] ?? null;

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxOpen(false);
      if (e.key === 'ArrowRight' && visibleImages.length > 1) {
        setActiveIndex((prev) => (prev + 1) % visibleImages.length);
      }
      if (e.key === 'ArrowLeft' && visibleImages.length > 1) {
        setActiveIndex((prev) => (prev - 1 + visibleImages.length) % visibleImages.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen, visibleImages.length]);

  const sizesForColour = useMemo(
    () => product.variants.filter((v) => v.colourName === selectedColour),
    [product.variants, selectedColour]
  );

  const getVariantStock = (v: Variant) =>
    selectedProductTypeId && v.stockByType?.[selectedProductTypeId]
      ? v.stockByType[selectedProductTypeId]
      : { availableQty: v.availableQty, stockState: v.stockState };

  const [selectedSize, setSelectedSize] = useState(
    sizesForColour.find((v) => getVariantStock(v).availableQty > 0)?.size ||
      sizesForColour[0]?.size ||
      ''
  );
  const [quantity, setQuantity] = useState(1);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [showSizeGuide, setShowSizeGuide] = useState(false);
  const [showFullCategoryChart, setShowFullCategoryChart] = useState(false);
  const [diagramZoomOpen, setDiagramZoomOpen] = useState(false);

  const categoryChartRows = Array.isArray(product.category.sizeChartJson)
    ? product.category.sizeChartJson
    : [];
  const selectedSizeRow = categoryChartRows.find(
    (r) => r.size.trim().toLowerCase() === selectedSize.trim().toLowerCase()
  );

  const selectedVariant = product.variants.find(
    (v) => v.colourName === selectedColour && v.size === selectedSize
  );
  const selectedVariantStock = selectedVariant ? getVariantStock(selectedVariant) : null;

  const displayFabricCare = selectedProductType?.fabricCare || product.fabricCare;

  const displayRegular = selectedProductType
    ? selectedProductType.priceNpr
    : selectedVariant?.regularPriceNpr ?? product.regularPriceNpr;
  const displayEffective = selectedProductType
    ? selectedProductType.priceNpr
    : selectedVariant?.effectivePriceNpr ?? product.effectivePriceNpr;
  const displayDiscount = selectedProductType
    ? 0
    : selectedVariant?.discountPercent ?? product.discountPercent;
  const displayOffer = selectedProductType
    ? false
    : selectedVariant?.hasActiveOffer ?? product.hasActiveOffer;

  const handleColourChange = (colour: string) => {
    setSelectedColour(colour);
    setActiveIndex(0);
    const matching = product.variants.filter((v) => v.colourName === colour);
    const firstInStock = matching.find((v) => getVariantStock(v).availableQty > 0) ?? matching[0];
    setSelectedSize(firstInStock?.size || '');
    setQuantity(1);
    setFeedback(null);
  };

  const handleAddToCart = async () => {
    if (!selectedVariant) {
      setFeedback({ type: 'err', msg: 'Please select a colour and size.' });
      return;
    }
    try {
      await addToCart(selectedVariant.id, quantity, selectedProductTypeId || undefined);
      setFeedback({ type: 'ok', msg: 'Added to your shopping bag.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Could not add to bag',
      });
    }
  };

  return (
    <div className="mx-auto max-w-7xl overflow-x-hidden px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
      <div className="mb-4 flex flex-wrap items-center gap-1.5 text-[11px] uppercase tracking-wider text-charcoal/60 sm:mb-6 sm:text-xs">
        <Link href="/shop" className="hover:text-terracotta">Shop</Link>
        <span>/</span>
        <Link href={`/category/${product.category.slug}`} className="hover:text-terracotta">
          {product.category.name}
        </Link>
        <span>/</span>
        <span className="text-charcoal">{product.name}</span>
      </div>

      <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
        {/* Image Gallery */}
        <div className="mx-auto flex w-full max-w-xl min-w-0 flex-col-reverse gap-3 sm:flex-row sm:gap-4 lg:sticky lg:top-24 lg:max-w-none lg:self-start">
          {visibleImages.length > 1 && (
            <div className="flex w-full gap-2.5 overflow-x-auto pb-1 sm:max-h-[480px] sm:w-20 sm:shrink-0 sm:flex-col sm:overflow-x-hidden sm:overflow-y-auto sm:pr-1 sm:pb-0 lg:max-h-[560px]">
              {visibleImages.map((img, idx) => {
                const isActive = idx === safeIndex;
                return (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    aria-label={`View image ${idx + 1}`}
                    className={`relative aspect-[3/4] w-16 shrink-0 overflow-hidden border transition-all sm:w-full ${
                      isActive
                        ? 'border-terracotta ring-1 ring-terracotta opacity-100'
                        : 'border-cream opacity-65 hover:border-charcoal/40 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={img.url}
                      alt={img.altText || `${product.name} view ${idx + 1}`}
                      className="h-full w-full object-contain"
                    />
                  </button>
                );
              })}
            </div>
          )}

          <div
            className={`group relative w-full aspect-[3/4] max-h-[65vh] overflow-hidden sm:flex-1 sm:min-w-0 sm:max-h-[480px] lg:max-h-[560px] ${
              activeImg ? '' : 'bg-stone'
            }`}
          >
            {activeImg ? (
              <img
                key={activeImg.id || activeImg.url}
                src={activeImg.url}
                alt={activeImg.altText || product.name}
                onClick={() => setLightboxOpen(true)}
                className="h-full w-full cursor-zoom-in object-contain transition-transform duration-500 group-hover:scale-[1.03]"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-charcoal/40">
                No image available
              </div>
            )}

            {activeImg && (
              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                aria-label="Zoom image"
                className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-ivory/85 text-charcoal shadow-sm backdrop-blur-sm transition hover:bg-ivory"
              >
                <Maximize2 className="h-4 w-4" />
              </button>
            )}

            {visibleImages.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setActiveIndex((prev) => (prev - 1 + visibleImages.length) % visibleImages.length)
                  }
                  aria-label="Previous image"
                  className="absolute left-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-ivory/85 text-charcoal shadow-sm backdrop-blur-sm transition hover:bg-ivory sm:opacity-0 sm:group-hover:opacity-100"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveIndex((prev) => (prev + 1) % visibleImages.length)}
                  aria-label="Next image"
                  className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-ivory/85 text-charcoal shadow-sm backdrop-blur-sm transition hover:bg-ivory sm:opacity-0 sm:group-hover:opacity-100"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
                <div className="absolute bottom-3 right-3 rounded-full bg-charcoal/75 px-2.5 py-0.5 text-[11px] font-medium tracking-wider text-ivory">
                  {safeIndex + 1} / {visibleImages.length}
                </div>
              </>
            )}
          </div>
        </div>

        {lightboxOpen && activeImg && (
          <div
            className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-charcoal/90 p-4 backdrop-blur-sm"
            onClick={() => setLightboxOpen(false)}
          >
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              aria-label="Close zoom view"
              className="absolute right-5 top-5 flex h-10 w-10 items-center justify-center rounded-full bg-ivory/15 text-ivory transition hover:bg-ivory/25"
            >
              <X className="h-5 w-5" />
            </button>

            <div
              className="relative flex max-h-[82vh] max-w-[90vw] items-center justify-center"
              onClick={(e) => e.stopPropagation()}
            >
              <img
                src={activeImg.url}
                alt={activeImg.altText || product.name}
                className="max-h-[82vh] max-w-[90vw] object-contain"
              />
              {visibleImages.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveIndex((prev) => (prev - 1 + visibleImages.length) % visibleImages.length)
                    }
                    aria-label="Previous image"
                    className="absolute left-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-ivory/20 text-ivory transition hover:bg-ivory/35"
                  >
                    <ChevronLeft className="h-6 w-6" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveIndex((prev) => (prev + 1) % visibleImages.length)}
                    aria-label="Next image"
                    className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-ivory/20 text-ivory transition hover:bg-ivory/35"
                  >
                    <ChevronRight className="h-6 w-6" />
                  </button>
                </>
              )}
            </div>

            {visibleImages.length > 1 && (
              <div
                className="mt-4 flex max-w-full gap-2 overflow-x-auto py-1"
                onClick={(e) => e.stopPropagation()}
              >
                {visibleImages.map((img, idx) => (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    className={`h-14 w-12 shrink-0 overflow-hidden border transition ${
                      idx === safeIndex
                        ? 'border-terracotta opacity-100'
                        : 'border-ivory/25 opacity-60 hover:opacity-100'
                    }`}
                  >
                    <img src={img.url} alt="" className="h-full w-full object-contain" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Product Info & Variant Matrix */}
        <div className="min-w-0">
          <div className="flex flex-wrap gap-2">
            {product.collections.map((c) => (
              <Link
                key={c.slug}
                href={`/collections/${c.slug}`}
                className="text-xs font-semibold uppercase tracking-widest text-terracotta hover:underline"
              >
                {c.name}
              </Link>
            ))}
          </div>

          {productTypes.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {productTypes.map((pt) => {
                const active = pt.id === selectedProductTypeId;
                return (
                  <button
                    key={pt.id}
                    type="button"
                    onClick={() => {
                      setSelectedProductTypeId(pt.id);
                      setQuantity(1);
                      setFeedback(null);
                    }}
                    className={`border px-3 py-1 text-xs font-semibold uppercase tracking-wider transition ${
                      active
                        ? 'border-charcoal bg-charcoal text-ivory'
                        : 'border-cream bg-ivory text-charcoal/80 hover:border-charcoal'
                    }`}
                  >
                    {pt.name}
                  </button>
                );
              })}
            </div>
          )}

          <h1 className="mt-2 font-serif text-2xl font-medium text-charcoal sm:text-3xl lg:text-4xl">
            {product.name}
          </h1>
          <p className="mt-1 text-xs text-charcoal/55">
            SKU: {selectedVariant?.sku || product.skuPrefix}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2.5 sm:mt-5 sm:gap-3">
            <span className="text-2xl font-semibold text-charcoal">
              {formatNPR(displayEffective)}
            </span>
            {displayOffer && (
              <>
                <span className="text-base text-charcoal/50 line-through">
                  {formatNPR(displayRegular)}
                </span>
                <span className="bg-terracotta px-2.5 py-0.5 text-xs font-semibold text-ivory">
                  {displayDiscount}% OFF — Save {formatNPR(displayRegular - displayEffective)}
                </span>
              </>
            )}
          </div>

          {product.shortDescription && (
            <p className="mt-4 text-sm leading-relaxed text-charcoal/80">
              {product.shortDescription}
            </p>
          )}

          {/* Colour Selector */}
          <div className="mt-7">
            <p className="text-xs font-semibold uppercase tracking-wider text-charcoal">
              Colour: <span className="font-normal text-charcoal/70">{selectedColour}</span>
            </p>
            <div className="mt-2.5 flex flex-wrap gap-3">
              {colours.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  onClick={() => handleColourChange(c.name)}
                  aria-label={c.name}
                  className={`flex items-center gap-2 border px-3 py-1.5 text-xs ${
                    selectedColour === c.name
                      ? 'border-charcoal bg-stone font-semibold'
                      : 'border-cream bg-ivory'
                  }`}
                >
                  <span
                    className="h-3.5 w-3.5 rounded-full border border-charcoal/20"
                    style={{ backgroundColor: c.hex }}
                  />
                  {c.name}
                </button>
              ))}
            </div>
          </div>

          {/* Size Selector */}
          <div className="mt-6">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-charcoal">
                Size: <span className="font-normal text-charcoal/70">{selectedSize}</span>
              </p>
              {product.sizeGuide?.rows && (
                <button
                  type="button"
                  onClick={() => setShowSizeGuide(true)}
                  className="text-xs underline text-charcoal/70 hover:text-terracotta"
                >
                  Size Guide
                </button>
              )}
            </div>
            <div className="mt-2.5 flex flex-wrap gap-2.5">
              {sizesForColour.map((v) => {
                const disabled = getVariantStock(v).availableQty <= 0;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => { setSelectedSize(v.size); setQuantity(1); setFeedback(null); }}
                    className={`min-w-12 border px-4 py-2 text-xs font-medium ${
                      selectedSize === v.size
                        ? 'border-charcoal bg-charcoal text-ivory'
                        : disabled
                        ? 'border-cream bg-stone/50 text-charcoal/40 line-through'
                        : 'border-cream bg-ivory text-charcoal hover:border-charcoal'
                    }`}
                  >
                    {v.size}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Category Size Chart & Fit Note */}
          {(selectedSizeRow || categoryChartRows.length > 0 || product.category.sizeChartImageUrl) && (
            <div className="mt-4 border border-cream bg-stone/35 p-4">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex-1 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-charcoal">
                      {selectedSizeRow
                        ? `Size ${selectedSizeRow.size} Fit & Measurements`
                        : `${product.category.name} Size Guide`}
                    </p>
                    {categoryChartRows.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowFullCategoryChart((prev) => !prev)}
                        className="text-[11px] font-semibold uppercase tracking-wider text-terracotta underline underline-offset-2 hover:text-maroon"
                      >
                        {showFullCategoryChart ? 'Hide Full Chart' : 'View Full Size Chart'}
                      </button>
                    )}
                  </div>

                  {selectedSizeRow ? (
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {selectedSizeRow.widthInches && (
                        <div className="border border-cream bg-ivory px-2.5 py-2">
                          <span className="block text-[10px] uppercase tracking-wider text-charcoal/55">
                            Width (W)
                          </span>
                          <span className="font-semibold text-charcoal">
                            {selectedSizeRow.widthInches}&quot;
                          </span>
                        </div>
                      )}
                      {selectedSizeRow.lengthInches && (
                        <div className="border border-cream bg-ivory px-2.5 py-2">
                          <span className="block text-[10px] uppercase tracking-wider text-charcoal/55">
                            Length (L)
                          </span>
                          <span className="font-semibold text-charcoal">
                            {selectedSizeRow.lengthInches}&quot;
                          </span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-charcoal/70">
                      Select a size above to see garment measurements.
                    </p>
                  )}
                </div>

                {product.category.sizeChartImageUrl && (
                  <button
                    type="button"
                    onClick={() => setDiagramZoomOpen(true)}
                    className="group relative w-full shrink-0 overflow-hidden border border-cream bg-white p-1.5 text-left transition hover:border-charcoal/40 sm:w-36"
                    title="Click to enlarge measurement guide"
                  >
                    <img
                      src={product.category.sizeChartImageUrl}
                      alt={`${product.category.name} measurement guide`}
                      className="h-28 w-full object-contain sm:h-24"
                    />
                    <span className="mt-1 block text-center text-[10px] font-medium uppercase tracking-wider text-charcoal/60 group-hover:text-terracotta">
                      How to Measure
                    </span>
                  </button>
                )}
              </div>

              {showFullCategoryChart && categoryChartRows.length > 0 && (
                <div className="mt-3 overflow-x-auto border-t border-cream pt-3">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-charcoal text-[10px] uppercase tracking-wider text-ivory">
                        <th className="px-2.5 py-2">Size</th>
                        <th className="px-2.5 py-2">Width (in)</th>
                        <th className="px-2.5 py-2">Length (in)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {categoryChartRows.map((row, idx) => {
                        const isSelected =
                          row.size.trim().toLowerCase() === selectedSize.trim().toLowerCase();
                        return (
                          <tr
                            key={idx}
                            className={`border-b border-cream last:border-0 ${
                              isSelected ? 'bg-terracotta/10 font-semibold text-charcoal' : 'bg-ivory'
                            }`}
                          >
                            <td className="px-2.5 py-2 font-semibold">{row.size}</td>
                            <td className="px-2.5 py-2">{row.widthInches || '—'}</td>
                            <td className="px-2.5 py-2">{row.lengthInches || '—'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {diagramZoomOpen && product.category.sizeChartImageUrl && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/85 p-4 backdrop-blur-sm"
              onClick={() => setDiagramZoomOpen(false)}
            >
              <div
                className="relative max-h-[88vh] max-w-3xl bg-white p-3 shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => setDiagramZoomOpen(false)}
                  aria-label="Close measurement guide"
                  className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-charcoal/80 text-ivory hover:bg-charcoal"
                >
                  <X className="h-4 w-4" />
                </button>
                <img
                  src={product.category.sizeChartImageUrl}
                  alt={`${product.category.name} measurement guide`}
                  className="max-h-[80vh] w-auto object-contain"
                />
              </div>
            </div>
          )}

          {/* Stock Status */}
          {selectedVariant && selectedVariantStock && (
            <div className="mt-4 text-xs font-medium">
              {selectedVariantStock.stockState === 'out_of_stock' ? (
                <span className="text-red-700">Out of Stock for this variant</span>
              ) : selectedVariantStock.stockState === 'low_stock' ? (
                <span className="text-terracotta">
                  Low Stock — Only {selectedVariantStock.availableQty} left
                </span>
              ) : (
                <span className="text-emerald-800">
                  In Stock ({selectedVariantStock.availableQty} available)
                </span>
              )}
            </div>
          )}

          {/* Quantity & Add to Cart */}
          <div className="mt-6 flex items-stretch gap-3 sm:gap-4">
            <div className="flex items-center border border-cream bg-ivory">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="px-3.5 py-3 text-sm"
              >
                -
              </button>
              <span className="px-3 text-sm font-medium">{quantity}</span>
              <button
                type="button"
                onClick={() =>
                  setQuantity((q) =>
                    Math.min(selectedVariantStock?.availableQty || 1, q + 1)
                  )
                }
                className="px-3.5 py-3 text-sm"
              >
                +
              </button>
            </div>

            <button
              type="button"
              disabled={loading || !selectedVariant || (selectedVariantStock?.availableQty ?? 0) <= 0}
              onClick={handleAddToCart}
              className="flex-1 bg-terracotta py-3.5 text-xs font-semibold uppercase tracking-[0.2em] text-ivory transition-colors hover:bg-maroon disabled:cursor-not-allowed disabled:bg-charcoal/30"
            >
              {selectedVariantStock?.availableQty === 0
                ? 'Out of Stock'
                : loading
                ? 'Adding...'
                : 'Add to Bag'}
            </button>
          </div>

          {feedback && (
            <div
              className={`mt-4 border p-3 text-xs ${
                feedback.type === 'ok'
                  ? 'border-emerald-700/30 bg-emerald-50 text-emerald-900'
                  : 'border-red-700/30 bg-red-50 text-red-900'
              }`}
            >
              {feedback.msg}{' '}
              {feedback.type === 'ok' && (
                <Link href="/cart" className="ml-2 font-semibold underline">
                  View Bag &rarr;
                </Link>
              )}
            </div>
          )}

          {/* Details & COD Info */}
          <div className="mt-8 space-y-4 border-t border-cream pt-6 text-sm text-charcoal/80">
            <div className="bg-stone/70 p-4 text-xs">
              <p className="font-semibold uppercase tracking-wider text-charcoal">
                Cash on Delivery Available
              </p>
              <p className="mt-1 text-charcoal/70">
                Pay in cash when your order arrives anywhere in Nepal.
              </p>
            </div>

            {product.fullDescription && (
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-charcoal">
                  Description
                </h2>
                <p className="mt-2 leading-relaxed">{product.fullDescription}</p>
              </div>
            )}

            {displayFabricCare && (
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-charcoal">
                  Fabric &amp; Care
                </h2>
                <p className="mt-2 leading-relaxed">{displayFabricCare}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Related Products */}
      {product.relatedProducts.length > 0 && (
        <section className="mt-14 border-t border-cream pt-10 sm:mt-20 sm:pt-12">
          <h2 className="mb-6 font-serif text-2xl font-medium text-charcoal sm:mb-8 sm:text-3xl">
            You May Also Like
          </h2>
          <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
            {product.relatedProducts.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      {/* Size Guide Modal */}
      {showSizeGuide && product.sizeGuide?.rows && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/50 p-4">
          <div className="w-full max-w-md bg-ivory p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-cream pb-3">
              <h3 className="font-serif text-xl">Size Guide ({product.sizeGuide.unit || 'inches'})</h3>
              <button type="button" onClick={() => setShowSizeGuide(false)} className="text-sm">
                Close
              </button>
            </div>
            <table className="mt-4 w-full text-left text-sm">
              <thead>
                <tr className="border-b border-cream text-xs uppercase text-charcoal/60">
                  <th className="py-2">Size</th>
                  <th className="py-2">Chest</th>
                  <th className="py-2">Length</th>
                </tr>
              </thead>
              <tbody>
                {product.sizeGuide.rows.map((r) => (
                  <tr key={r.size} className="border-b border-cream/60">
                    <td className="py-2 font-medium">{r.size}</td>
                    <td className="py-2">{r.chest}</td>
                    <td className="py-2">{r.length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

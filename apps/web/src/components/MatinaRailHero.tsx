'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Check, ShoppingBag, ShoppingBasket, Trash2, X } from 'lucide-react';
import { formatNPR } from '@matina/shared';
import { apiFetch } from '@/lib/api';
import { useCart } from './CartContext';
import { ProductCardProps } from './ProductCard';
import { ClothingRailHero, RailGarment } from './ClothingRailHero';

export interface CustomRailItem {
  id: string;
  name: string;
  imageUrl: string;
  backImageUrl?: string;
  sideImageUrl?: string;
  priceText?: string;
  link?: string;
  categoryName?: string;
}

interface ProductVariantInfo {
  id: string;
  colourName: string;
  colourHex: string;
  size: string;
  availableQty: number;
  effectivePriceNpr: number;
}

interface RailBasketEntry {
  id: string;
  product?: ProductCardProps;
  custom?: CustomRailItem;
  selectedColour?: string;
  selectedSize?: string;
  addedToBag?: boolean;
}

interface MatinaRailHeroProps {
  products: ProductCardProps[];
  customItems?: CustomRailItem[];
  heading?: string | null;
  subheading?: string | null;
  ctaText?: string | null;
  ctaLink?: string | null;
  eyebrow?: string;
  autoplay?: boolean;
  hangerStyle?: 'wood' | 'matte';
}

const GRAIN = `url("data:image/svg+xml,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.9 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>"
)}")`;

function StudioLight() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(100deg, rgb(255 255 255 / 0.6), rgb(255 255 255 / 0) 48%), radial-gradient(70% 55% at 72% 8%, rgb(255 255 255 / 0.35), transparent 70%), linear-gradient(to bottom, transparent 70%, rgb(70 55 40 / 0.08))',
        }}
      />
      <div
        className="absolute inset-0 opacity-[0.06] mix-blend-multiply"
        style={{ backgroundImage: GRAIN }}
      />
    </div>
  );
}

function useRailHeight() {
  const [height, setHeight] = useState(420);
  useEffect(() => {
    const pick = () => Math.round(Math.min(500, Math.max(290, window.innerHeight * 0.5)));
    setHeight(pick());
    const onResize = () => setHeight(pick());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return height;
}

function inferKind(name: string, category: string): RailGarment['kind'] {
  const text = `${name} ${category}`.toLowerCase();
  if (text.includes('hoodie') || text.includes('sweatshirt')) return 'hoodie';
  if (text.includes('jacket')) return 'jacket';
  if (text.includes('coat')) return 'coat';
  if (text.includes('knit') || text.includes('cardigan') || text.includes('sweater')) return 'knit';
  if (text.includes('shirt') && !text.includes('t-shirt') && !text.includes('tee')) return 'shirt';
  return 'tee';
}

export function MatinaRailHero({
  products,
  customItems = [],
  heading,
  subheading,
  ctaText,
  ctaLink,
  eyebrow = 'MATINA CLOTHING · FEATURED RAIL',
  autoplay = true,
  hangerStyle = 'wood',
}: MatinaRailHeroProps) {
  const maxHeight = useRailHeight();
  const { addToCart } = useCart();
  const [coarse, setCoarse] = useState(false);

  const basketRef = useRef<HTMLDivElement | null>(null);
  const [basketOpen, setBasketOpen] = useState(false);
  const [basketItems, setBasketItems] = useState<RailBasketEntry[]>([]);
  const [variantsBySlug, setVariantsBySlug] = useState<Record<string, ProductVariantInfo[]>>({});
  const [addingId, setAddingId] = useState<string | null>(null);
  const [justDropped, setJustDropped] = useState(false);
  const [dragState, setDragState] = useState<{
    active: boolean;
    item: RailGarment | null;
    overBasket: boolean;
  }>({ active: false, item: null, overBasket: false });

  useEffect(() => {
    setCoarse(window.matchMedia('(hover: none)').matches);
  }, []);

  const validCustom = useMemo(
    () => customItems.filter((c) => Boolean(c.imageUrl)),
    [customItems]
  );

  const railProducts = useMemo(
    () => products.slice(0, Math.max(0, 8 - validCustom.length)),
    [products, validCustom.length]
  );

  const garments: RailGarment[] = useMemo(
    () => [
      ...validCustom.map((c) => ({
        id: c.id,
        name: c.name || 'Featured Piece',
        description: c.categoryName || 'Featured',
        kind: inferKind(c.name || '', c.categoryName || ''),
        image: c.imageUrl,
        backImage: c.backImageUrl || undefined,
        sideImage: c.sideImageUrl || undefined,
        tag: c.priceText || undefined,
        details: c.categoryName ? [c.categoryName] : undefined,
      })),
      ...railProducts.map((p) => ({
        id: p.id,
        name: p.name,
        description: p.category.name,
        kind: inferKind(p.name, p.category.name),
        color: p.colours?.[0]?.hex || '#1C1917',
        image: p.imageUrl ?? undefined,
        backImage: p.hoverImageUrl ?? undefined,
        sideImage: p.sideImageUrl ?? undefined,
        tag: formatNPR(p.effectivePriceNpr),
        details: [
          p.category.name,
          p.inStock ? 'In Stock' : 'Out of Stock',
          ...(p.hasActiveOffer && p.discountPercent > 0 ? [`${p.discountPercent}% OFF`] : []),
        ],
      })),
    ],
    [validCustom, railProducts]
  );

  const byId = useMemo(
    () => new Map(railProducts.map((p) => [p.id, p])),
    [railProducts]
  );
  const customById = useMemo(
    () => new Map(validCustom.map((c) => [c.id, c])),
    [validCustom]
  );

  const ensureVariants = useCallback(
    async (slug: string) => {
      if (variantsBySlug[slug]) return variantsBySlug[slug];
      try {
        const detail = await apiFetch<{ variants: ProductVariantInfo[] }>(
          `/storefront/products/${slug}`
        );
        setVariantsBySlug((prev) => ({ ...prev, [slug]: detail.variants }));
        return detail.variants;
      } catch {
        return [];
      }
    },
    [variantsBySlug]
  );

  const addEntryToRailBasket = useCallback(
    async (id: string) => {
      const product = byId.get(id);
      const custom = customById.get(id);
      if (!product && !custom) return;

      setJustDropped(true);
      window.setTimeout(() => setJustDropped(false), 550);

      if (product) {
        const variants = await ensureVariants(product.slug);
        const firstAvailable = variants.find((v) => v.availableQty > 0) ?? variants[0];
        setBasketItems((prev) => {
          if (prev.some((e) => e.id === product.id)) return prev;
          return [
            ...prev,
            {
              id: product.id,
              product,
              selectedColour: firstAvailable?.colourName || product.colours?.[0]?.name || '',
              selectedSize: firstAvailable?.size || '',
            },
          ];
        });
      } else if (custom) {
        setBasketItems((prev) => {
          if (prev.some((e) => e.id === custom.id)) return prev;
          return [...prev, { id: custom.id, custom }];
        });
      }
    },
    [byId, customById, ensureVariants]
  );

  const handleDropToBasket = useCallback(
    (item: RailGarment) => {
      void addEntryToRailBasket(item.id);
    },
    [addEntryToRailBasket]
  );

  const handleAddBasketEntryToBag = async (entry: RailBasketEntry) => {
    if (!entry.product) return;
    const variants = await ensureVariants(entry.product.slug);
    const chosen =
      variants.find(
        (v) =>
          (!entry.selectedColour || v.colourName === entry.selectedColour) &&
          (!entry.selectedSize || v.size === entry.selectedSize)
      ) ??
      variants.find((v) => v.availableQty > 0) ??
      variants[0];

    if (!chosen) return;
    setAddingId(entry.id);
    try {
      await addToCart(chosen.id, 1);
      setBasketItems((prev) =>
        prev.map((e) => (e.id === entry.id ? { ...e, addedToBag: true } : e))
      );
    } finally {
      setAddingId(null);
    }
  };

  const total = String(garments.length).padStart(2, '0');

  return (
    <div className="relative">
      <ClothingRailHero
        id="featured-rail"
        items={garments}
        hanger={hangerStyle}
        aria-label={heading || 'Featured Collection Rail'}
        autoplay={autoplay}
        maxHeight={maxHeight}
        basketRef={basketRef}
        onDragStateChange={setDragState}
        onDropToBasket={handleDropToBasket}
        labels={{ front: 'Front', back: 'Back', close: 'Back to the rail', show: 'Show' }}
        className="relative flex flex-col border-b border-cream bg-stone/40 pt-4 md:min-h-[82vh] md:justify-center"
        backdrop={<StudioLight />}
        header={
          <div className="relative z-10 mx-auto flex w-full max-w-7xl items-baseline justify-between gap-6 px-4 pt-4 sm:px-6 lg:px-8">
            <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-terracotta">
              {eyebrow}
            </p>
            <p className="hidden text-[11px] font-medium uppercase tracking-[0.2em] text-charcoal/60 sm:block">
              <span className="tabular-nums">{total}</span> pieces on the rail
            </p>
          </div>
        }
        aside={
          <h1 className="order-last font-serif text-3xl font-medium leading-[1.02] tracking-wide text-charcoal sm:text-5xl lg:text-6xl md:order-none">
            {heading || 'CULTURE ON WEAR'}
          </h1>
        }
        footerClassName="relative z-10 mx-auto grid w-full max-w-7xl items-end gap-x-10 gap-y-6 px-4 pb-10 pt-2 sm:px-6 md:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] md:pb-12 lg:px-8"
        renderCaption={(item, context) => {
          const product = item ? byId.get(item.id) : null;
          const custom = item ? customById.get(item.id) : null;
          if ((!product && !custom) || context.index === null) {
            return (
              <div className="flex flex-col gap-4 border-t border-cream pt-4">
                <p className="text-sm leading-relaxed text-charcoal/70">
                  {subheading ||
                    (coarse
                      ? 'Tap any piece on the rail to turn it forward, or inspect it up close.'
                      : 'Hover across the rail, drag a piece into your Rail Basket, or click to take it down.')}
                </p>
                <Link
                  href={ctaLink || '/shop'}
                  className="inline-block self-start bg-terracotta px-6 py-2.5 text-xs font-semibold uppercase tracking-[0.2em] text-ivory transition-colors hover:bg-maroon"
                >
                  {ctaText || 'Shop Collection'}
                </Link>
              </div>
            );
          }

          if (custom) {
            return (
              <div key={custom.id} className="flex flex-col gap-2 border-t border-charcoal pt-4">
                <div className="flex items-baseline justify-between gap-4">
                  <p className="text-[11px] font-medium uppercase tracking-widest text-charcoal/60 tabular-nums">
                    {String(context.index + 1).padStart(2, '0')} / {total}
                  </p>
                  {custom.priceText && (
                    <p className="text-sm font-semibold text-charcoal">{custom.priceText}</p>
                  )}
                </div>
                <p className="font-serif text-lg font-medium leading-snug text-charcoal">
                  {custom.name || 'Featured Piece'}{' '}
                  {custom.categoryName && (
                    <span className="font-sans text-xs font-normal text-charcoal/60">
                      — {custom.categoryName}
                    </span>
                  )}
                </p>
                <div className="mt-2 flex items-center gap-5">
                  <button
                    type="button"
                    onClick={context.open}
                    className="text-xs font-semibold uppercase tracking-widest text-terracotta underline underline-offset-4 hover:text-maroon"
                  >
                    Take it down
                  </button>
                  <Link
                    href={custom.link || '/shop'}
                    className="text-xs font-semibold uppercase tracking-widest text-charcoal/70 hover:text-charcoal"
                  >
                    Explore &rarr;
                  </Link>
                </div>
              </div>
            );
          }

          return (
            <div key={product!.id} className="flex flex-col gap-2 border-t border-charcoal pt-4">
              <div className="flex items-baseline justify-between gap-4">
                <p className="text-[11px] font-medium uppercase tracking-widest text-charcoal/60 tabular-nums">
                  {String(context.index + 1).padStart(2, '0')} / {total}
                </p>
                <div className="flex items-baseline gap-2">
                  <p className="text-sm font-semibold text-charcoal tabular-nums">
                    {formatNPR(product!.effectivePriceNpr)}
                  </p>
                  {product!.hasActiveOffer && (
                    <p className="text-xs text-charcoal/45 line-through tabular-nums">
                      {formatNPR(product!.regularPriceNpr)}
                    </p>
                  )}
                </div>
              </div>
              <p className="font-serif text-lg font-medium leading-snug text-charcoal">
                {product!.name}{' '}
                <span className="font-sans text-xs font-normal text-charcoal/60">
                  — {product!.category.name}
                </span>
              </p>
              <div className="mt-2 flex items-center gap-5">
                <button
                  type="button"
                  onClick={context.open}
                  className="text-xs font-semibold uppercase tracking-widest text-terracotta underline underline-offset-4 hover:text-maroon"
                >
                  Take it down
                </button>
                <Link
                  href={`/product/${product!.slug}`}
                  className="text-xs font-semibold uppercase tracking-widest text-charcoal/70 hover:text-charcoal"
                >
                  View Product &rarr;
                </Link>
              </div>
            </div>
          );
        }}
        renderDetail={(item, context) => {
          const product = byId.get(item.id);
          const custom = customById.get(item.id);
          if (!product && !custom) return null;
          if (custom) {
            return (
              <div className="mx-auto flex w-full max-w-sm flex-col gap-5 text-left md:mx-0">
                <div className="flex flex-col gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-widest text-charcoal/60">
                    On the rail &middot;{' '}
                    <span className="tabular-nums">
                      {context.index + 1} of {context.total}
                    </span>
                  </p>
                  <div className="flex items-baseline justify-between gap-4">
                    <h3
                      id={context.titleId}
                      className="font-serif text-2xl font-medium leading-tight text-charcoal sm:text-3xl"
                    >
                      {custom.name || 'Featured Piece'}
                    </h3>
                    {custom.priceText && (
                      <p className="shrink-0 text-lg font-semibold text-charcoal">
                        {custom.priceText}
                      </p>
                    )}
                  </div>
                  {custom.categoryName && (
                    <p className="text-xs uppercase tracking-wider text-charcoal/60">
                      {custom.categoryName}
                    </p>
                  )}
                </div>
                {context.hasBack && (
                  <div role="group" aria-label="View" className="flex gap-6">
                    {(['front', 'back'] as const).map((face) => (
                      <button
                        key={face}
                        type="button"
                        aria-pressed={context.side === face}
                        onClick={() => context.turnTo(face)}
                        className={`relative pb-1.5 text-xs font-semibold uppercase tracking-widest transition-colors ${
                          context.side === face ? 'text-charcoal' : 'text-charcoal/50 hover:text-charcoal'
                        }`}
                      >
                        {face === 'front' ? 'Front' : 'Back'}
                        <span
                          aria-hidden="true"
                          className={`absolute inset-x-0 bottom-0 h-px origin-left bg-charcoal transition-transform duration-300 ${
                            context.side === face ? 'scale-x-100' : 'scale-x-0'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                )}
                <div className="flex flex-col gap-3 pt-2">
                  <Link
                    href={custom.link || '/shop'}
                    onClick={context.close}
                    className="w-full bg-terracotta py-3 text-center text-xs font-semibold uppercase tracking-[0.2em] text-ivory transition-colors hover:bg-maroon"
                  >
                    Shop Collection
                  </Link>
                  <button
                    type="button"
                    onClick={context.close}
                    className="text-xs font-medium uppercase tracking-wider text-charcoal/65 hover:text-charcoal"
                  >
                    Back to the rail
                  </button>
                </div>
              </div>
            );
          }

          return (
            <div className="mx-auto flex w-full max-w-sm flex-col gap-5 text-left md:mx-0">
              <div className="flex flex-col gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-widest text-charcoal/60">
                  On the rail &middot;{' '}
                  <span className="tabular-nums">
                    {context.index + 1} of {context.total}
                  </span>
                </p>
                <div className="flex items-baseline justify-between gap-4">
                  <h3
                    id={context.titleId}
                    className="font-serif text-2xl font-medium leading-tight text-charcoal sm:text-3xl"
                  >
                    {product!.name}
                  </h3>
                  <p className="shrink-0 text-lg font-semibold text-charcoal tabular-nums">
                    {formatNPR(product!.effectivePriceNpr)}
                  </p>
                </div>
                <p className="text-xs uppercase tracking-wider text-charcoal/60">
                  {product!.category.name}
                </p>
              </div>

              {context.hasBack && (
                <div role="group" aria-label="View" className="flex gap-6">
                  {(['front', 'back'] as const).map((face) => (
                    <button
                      key={face}
                      type="button"
                      aria-pressed={context.side === face}
                      onClick={() => context.turnTo(face)}
                      className={`relative pb-1.5 text-xs font-semibold uppercase tracking-widest transition-colors ${
                        context.side === face
                          ? 'text-charcoal'
                          : 'text-charcoal/50 hover:text-charcoal'
                      }`}
                    >
                      {face === 'front' ? 'Front' : 'Back'}
                      <span
                        aria-hidden="true"
                        className={`absolute inset-x-0 bottom-0 h-px origin-left bg-charcoal transition-transform duration-300 ${
                          context.side === face ? 'scale-x-100' : 'scale-x-0'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              )}

              {product!.colours && product!.colours.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-charcoal/60">Colours:</span>
                  {product!.colours.map((c) => (
                    <span
                      key={c.name}
                      title={c.name}
                      className="inline-block h-4 w-4 rounded-full border border-charcoal/20"
                      style={{ backgroundColor: c.hex }}
                    />
                  ))}
                </div>
              )}

              <div className="flex flex-col gap-2.5 pt-2">
                <Link
                  href={`/product/${product!.slug}`}
                  onClick={context.close}
                  className="w-full bg-terracotta py-3 text-center text-xs font-semibold uppercase tracking-[0.2em] text-ivory transition-colors hover:bg-maroon"
                >
                  Select Size &amp; Buy
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    void addEntryToRailBasket(product!.id);
                    context.close();
                    setBasketOpen(true);
                  }}
                  className="inline-flex w-full items-center justify-center gap-2 border border-charcoal bg-ivory/70 py-2.5 text-xs font-semibold uppercase tracking-widest text-charcoal transition-colors hover:bg-charcoal hover:text-ivory"
                >
                  <ShoppingBasket className="h-3.5 w-3.5" />
                  Put in Rail Basket
                </button>
                <button
                  type="button"
                  onClick={context.close}
                  className="pt-1 text-xs font-medium uppercase tracking-wider text-charcoal/65 hover:text-charcoal"
                >
                  Back to the rail
                </button>
              </div>
            </div>
          );
        }}
      />

      {/* Persistent Rail Basket Tray (Dashboard Selection Basket) */}
      <div
        ref={basketRef}
        className={`fixed bottom-5 right-5 z-40 transition-all duration-300 ${
          dragState.overBasket
            ? 'scale-110'
            : justDropped
            ? 'scale-105'
            : 'scale-100'
        }`}
      >
        {basketOpen && (
          <div className="mb-3 w-80 max-w-[calc(100vw-2.5rem)] border border-charcoal/15 bg-ivory/90 p-4 shadow-2xl backdrop-blur-md">
            <div className="flex items-center justify-between border-b border-cream pb-2.5">
              <div className="flex items-center gap-2">
                <ShoppingBasket className="h-4 w-4 text-terracotta" />
                <span className="text-xs font-semibold uppercase tracking-widest text-charcoal">
                  Rail Basket ({basketItems.length})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setBasketOpen(false)}
                aria-label="Close rail basket"
                className="text-charcoal/60 hover:text-charcoal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {basketItems.length === 0 ? (
              <p className="py-6 text-center text-xs text-charcoal/60">
                Drag any piece down from the rail into this basket, then choose your size to add to bag.
              </p>
            ) : (
              <div className="mt-3 max-h-72 space-y-3 overflow-y-auto pr-1">
                {basketItems.map((entry) => {
                  const p = entry.product;
                  const c = entry.custom;
                  const variants = p ? variantsBySlug[p.slug] || [] : [];
                  const colours = Array.from(
                    new Map(variants.map((v) => [v.colourName, v.colourHex])).entries()
                  );
                  const sizes = variants.filter(
                    (v) => !entry.selectedColour || v.colourName === entry.selectedColour
                  );

                  return (
                    <div
                      key={entry.id}
                      className="flex gap-3 border-b border-cream pb-3 last:border-0 last:pb-0"
                    >
                      {(p?.imageUrl || c?.imageUrl) && (
                        <img
                          src={p?.imageUrl || c?.imageUrl}
                          alt={p?.name || c?.name || ''}
                          className="h-16 w-12 shrink-0 object-contain"
                        />
                      )}
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <p className="truncate font-serif text-sm font-medium text-charcoal">
                            {p?.name || c?.name}
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              setBasketItems((prev) => prev.filter((i) => i.id !== entry.id))
                            }
                            aria-label="Remove from rail basket"
                            className="text-charcoal/40 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <p className="text-xs font-semibold text-charcoal/80">
                          {p ? formatNPR(p.effectivePriceNpr) : c?.priceText || ''}
                        </p>

                        {p && variants.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {colours.length > 0 && (
                              <select
                                value={entry.selectedColour || ''}
                                onChange={(e) => {
                                  const nextCol = e.target.value;
                                  const firstSize =
                                    variants.find((v) => v.colourName === nextCol)?.size || '';
                                  setBasketItems((prev) =>
                                    prev.map((item) =>
                                      item.id === entry.id
                                        ? {
                                            ...item,
                                            selectedColour: nextCol,
                                            selectedSize: firstSize,
                                            addedToBag: false,
                                          }
                                        : item
                                    )
                                  );
                                }}
                                className="border border-cream bg-white px-1.5 py-1 text-[11px]"
                              >
                                {colours.map(([name]) => (
                                  <option key={name} value={name}>
                                    {name}
                                  </option>
                                ))}
                              </select>
                            )}
                            {sizes.length > 0 && (
                              <select
                                value={entry.selectedSize || ''}
                                onChange={(e) =>
                                  setBasketItems((prev) =>
                                    prev.map((item) =>
                                      item.id === entry.id
                                        ? {
                                            ...item,
                                            selectedSize: e.target.value,
                                            addedToBag: false,
                                          }
                                        : item
                                    )
                                  )
                                }
                                className="border border-cream bg-white px-1.5 py-1 text-[11px]"
                              >
                                {sizes.map((v) => (
                                  <option
                                    key={v.id}
                                    value={v.size}
                                    disabled={v.availableQty <= 0}
                                  >
                                    {v.size}
                                    {v.availableQty <= 0 ? ' (Out)' : ''}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                        )}

                        {p ? (
                          <button
                            type="button"
                            disabled={addingId === entry.id}
                            onClick={() => void handleAddBasketEntryToBag(entry)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider transition ${
                              entry.addedToBag
                                ? 'bg-emerald-700 text-ivory'
                                : 'bg-terracotta text-ivory hover:bg-maroon'
                            }`}
                          >
                            {entry.addedToBag ? (
                              <>
                                <Check className="h-3 w-3" /> Added to Bag
                              </>
                            ) : addingId === entry.id ? (
                              'Adding...'
                            ) : (
                              <>
                                <ShoppingBag className="h-3 w-3" /> Add to Bag
                              </>
                            )}
                          </button>
                        ) : (
                          <Link
                            href={c?.link || '/shop'}
                            className="inline-block text-[11px] font-semibold uppercase tracking-wider text-terracotta hover:underline"
                          >
                            View Piece &rarr;
                          </Link>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={() => setBasketOpen((v) => !v)}
          aria-label={`Rail Basket (${basketItems.length})`}
          className={`group relative flex flex-col items-center rounded-2xl border px-3.5 pb-2 pt-2.5 shadow-xl backdrop-blur-md transition-all duration-300 ${
            dragState.overBasket
              ? 'border-terracotta bg-terracotta/15 ring-4 ring-terracotta/30'
              : dragState.active
              ? 'border-terracotta/70 bg-ivory/90 ring-2 ring-terracotta/20'
              : 'border-charcoal/15 bg-ivory/85 hover:border-charcoal/40 hover:bg-ivory'
          }`}
        >
          {/* Item count badge */}
          <span
            className={`absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] font-bold shadow transition-transform ${
              justDropped ? 'scale-125' : 'scale-100'
            } ${
              basketItems.length > 0
                ? 'bg-terracotta text-ivory'
                : 'bg-charcoal text-ivory'
            }`}
          >
            {basketItems.length}
          </span>

          {/* Boutique Woven / Wire Basket SVG */}
          <svg
            viewBox="0 0 88 68"
            className="h-12 w-16 drop-shadow-sm transition-transform duration-300 group-hover:scale-105"
            aria-hidden="true"
          >
            {/* Floor shadow */}
            <ellipse cx="44" cy="63" rx="28" ry="3.5" fill="rgb(28 25 23 / 0.14)" />

            {/* Handle (tilts back slightly when dragging over) */}
            <g
              className="origin-[44px_26px] transition-transform duration-300"
              style={{
                transform: dragState.overBasket
                  ? 'translateY(-3px) scaleY(1.06)'
                  : 'none',
              }}
            >
              <path
                d="M23 26 C24 8, 64 8, 65 26"
                fill="none"
                stroke="#3A332E"
                strokeWidth="3.2"
                strokeLinecap="round"
              />
              <rect
                x="35"
                y="8.5"
                width="18"
                height="5"
                rx="2.5"
                fill="#8B5A2B"
                stroke="#5C3A1B"
                strokeWidth="0.8"
              />
            </g>

            {/* Basket interior */}
            <path
              d="M14 26 L74 26 L66 57 C65.4 59.4 63.4 61 61 61 L27 61 C24.6 61 22.6 59.4 22 57 Z"
              fill="#D9CBB8"
              stroke="#4A4038"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            {/* Inner depth */}
            <path
              d="M17 28 L71 28 L65 36 L23 36 Z"
              fill="#B9A68E"
              opacity="0.65"
            />

            {/* Woven horizontal bands */}
            <path
              d="M16.5 36 L71.5 36 M18.8 45 L69.2 45 M21 53.5 L67 53.5"
              stroke="#6F5B48"
              strokeWidth="1.2"
              strokeOpacity="0.55"
            />
            {/* Woven vertical ribs */}
            <path
              d="M27 28 L29.5 60 M36 28 L37 60 M44 28 L44 60 M52 28 L51 60 M61 28 L58.5 60"
              stroke="#6F5B48"
              strokeWidth="1.2"
              strokeOpacity="0.55"
            />

            {/* Top rim */}
            <rect
              x="11"
              y="23"
              width="66"
              height="5.5"
              rx="2.75"
              fill="#9C6B3F"
              stroke="#4A4038"
              strokeWidth="1.3"
            />
            <line
              x1="14"
              y1="24.6"
              x2="74"
              y2="24.6"
              stroke="white"
              strokeOpacity="0.3"
              strokeWidth="0.9"
              strokeLinecap="round"
            />
          </svg>

          <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-widest text-charcoal">
            {dragState.overBasket
              ? 'Drop Here'
              : dragState.active
              ? 'Drop in Basket'
              : 'Rail Basket'}
          </span>
        </button>
      </div>
    </div>
  );
}

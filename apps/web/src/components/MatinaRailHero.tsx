'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowDown, Check, RotateCcw, ShoppingBag, ShoppingBasket, X } from 'lucide-react';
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

interface RailCategoryOption {
  id: string;
  name: string;
  slug: string;
  imageUrl?: string | null;
  displayOrder?: number;
}

interface MatinaRailHeroProps {
  products: ProductCardProps[];
  railProducts?: ProductCardProps[];
  categories?: RailCategoryOption[];
  railCategoryIds?: string[];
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
  railProducts: allPoolProducts,
  categories = [],
  railCategoryIds,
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

  const basketRef = useRef<HTMLButtonElement | null>(null);
  const [basketOpen, setBasketOpen] = useState(false);
  const [basketOffset, setBasketOffset] = useState({ x: 0, y: 0 });
  const basketDrag = useRef({
    active: false,
    moved: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
  });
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

  const [selectedCategory, setSelectedCategory] = useState<string>('featured');

  const productPool = useMemo(
    () => (allPoolProducts && allPoolProducts.length > 0 ? allPoolProducts : products),
    [allPoolProducts, products]
  );

  const orderedCategories = useMemo(() => {
    const withProducts = categories.filter((c) =>
      productPool.some((p) => p.category.slug === c.slug || p.category.name === c.name)
    );
    if (railCategoryIds && railCategoryIds.length > 0) {
      const byIdMap = new Map(withProducts.map((c) => [c.id, c]));
      const ordered = railCategoryIds
        .map((id) => byIdMap.get(id))
        .filter((c): c is RailCategoryOption => Boolean(c));
      if (ordered.length > 0) return ordered;
    }
    return withProducts;
  }, [categories, productPool, railCategoryIds]);

  const validCustom = useMemo(
    () =>
      selectedCategory === 'featured'
        ? customItems.filter((c) => Boolean(c.imageUrl))
        : [],
    [customItems, selectedCategory]
  );

  const railProducts = useMemo(() => {
    if (selectedCategory === 'featured') {
      return products.slice(0, Math.max(0, 8 - validCustom.length));
    }
    const cat = orderedCategories.find((c) => c.id === selectedCategory);
    if (!cat) return products.slice(0, 8);
    return productPool
      .filter((p) => p.category.slug === cat.slug || p.category.name === cat.name)
      .slice(0, 8);
  }, [selectedCategory, products, validCustom.length, orderedCategories, productPool]);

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
      if (basketRef.current) {
        basketRef.current.animate(
          [
            { transform: 'scale(1)' },
            { transform: 'scale(1.14, 0.84) translateY(5px)', offset: 0.3 },
            { transform: 'scale(0.95, 1.07) translateY(-4px)', offset: 0.65 },
            { transform: 'scale(1)' },
          ],
          { duration: 480, easing: 'cubic-bezier(.22,.85,.3,1)' }
        );
      }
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
        className="relative flex flex-col border-b border-cream bg-transparent pt-4 md:min-h-[82vh] md:justify-center"
        backdrop={<StudioLight />}
        header={
          <div className="relative z-10 mx-auto flex w-full max-w-7xl flex-col gap-3 px-4 pt-4 sm:px-6 lg:px-8">
            <div className="flex items-baseline justify-between gap-6">
              <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-terracotta">
                {eyebrow}
              </p>
              <div className="hidden items-center gap-4 text-[11px] font-medium uppercase tracking-[0.18em] text-charcoal/60 md:flex">
                <span className="inline-flex items-center gap-1 text-terracotta/90">
                  <ArrowDown className="h-3 w-3" />
                  Drag any piece to Basket
                </span>
                <span aria-hidden="true">&middot;</span>
                <span>
                  <span className="tabular-nums">{total}</span> pieces on the rail
                </span>
              </div>
            </div>

            {orderedCategories.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('featured')}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider transition-all ${
                    selectedCategory === 'featured'
                      ? 'border-charcoal bg-charcoal text-ivory shadow-sm'
                      : 'border-charcoal/15 bg-ivory/80 text-charcoal/75 hover:border-charcoal/40 hover:text-charcoal'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      selectedCategory === 'featured' ? 'bg-terracotta' : 'bg-charcoal/30'
                    }`}
                  />
                  Featured Rail
                </button>
                {orderedCategories.map((cat) => {
                  const active = selectedCategory === cat.id;
                  const count = productPool.filter(
                    (p) => p.category.slug === cat.slug || p.category.name === cat.name
                  ).length;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategory(cat.id)}
                      className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider transition-all ${
                        active
                          ? 'border-charcoal bg-charcoal text-ivory shadow-sm'
                          : 'border-charcoal/15 bg-ivory/80 text-charcoal/75 hover:border-charcoal/40 hover:text-charcoal'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          active ? 'bg-terracotta' : 'bg-charcoal/30'
                        }`}
                      />
                      <span>{cat.name}</span>
                      <span
                        className={`text-[10px] tabular-nums ${
                          active ? 'text-ivory/75' : 'text-charcoal/45'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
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
                  className="hidden w-full items-center justify-center gap-2 border border-charcoal bg-ivory/70 py-2.5 text-xs font-semibold uppercase tracking-widest text-charcoal transition-colors hover:bg-charcoal hover:text-ivory md:inline-flex"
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

      {/* Persistent Draggable Rail Basket Tray (Desktop/Tablet only) */}
      <div
        className="fixed bottom-5 right-5 z-40 hidden flex-col items-end md:flex"
        style={{
          transform: `translate3d(${basketOffset.x}px, ${basketOffset.y}px, 0)`,
        }}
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
                            aria-label="Return to rail"
                            title="Return to rail"
                            className="text-charcoal/45 hover:text-terracotta"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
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

            {basketItems.length > 0 && (
              <div className="mt-3 flex items-center justify-between gap-2 border-t border-cream pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setBasketItems([]);
                    if (basketRef.current) {
                      basketRef.current.animate(
                        [
                          { transform: 'scale(1)' },
                          { transform: 'scale(0.94, 1.06) translateY(-4px)', offset: 0.4 },
                          { transform: 'scale(1)' },
                        ],
                        { duration: 380, easing: 'cubic-bezier(.22,.85,.3,1)' }
                      );
                    }
                  }}
                  className="inline-flex items-center gap-1.5 border border-charcoal/25 px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-charcoal hover:border-charcoal hover:bg-stone/40"
                >
                  <RotateCcw className="h-3 w-3" />
                  Send All to Rail
                </button>
                {basketItems.some((e) => e.product && !e.addedToBag) && (
                  <button
                    type="button"
                    onClick={async () => {
                      for (const entry of basketItems) {
                        if (entry.product && !entry.addedToBag) {
                          await handleAddBasketEntryToBag(entry);
                        }
                      }
                    }}
                    className="inline-flex items-center gap-1.5 bg-charcoal px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-ivory hover:bg-terracotta"
                  >
                    <ShoppingBag className="h-3 w-3" />
                    Add All to Bag
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {basketItems.length === 0 && !basketOpen && !dragState.active && (
          <div className="mb-1 flex items-center gap-1 rounded-full border border-charcoal/10 bg-ivory/90 px-2.5 py-0.5 text-[10px] font-medium tracking-wide text-charcoal/75 shadow-sm backdrop-blur-sm">
            <ArrowDown className="h-2.5 w-2.5 text-terracotta" />
            <span>Drag products here</span>
          </div>
        )}

        <button
          ref={basketRef}
          type="button"
          aria-label={`Rail Basket (${basketItems.length})`}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            basketDrag.current = {
              active: true,
              moved: false,
              pointerId: e.pointerId,
              startX: e.clientX,
              startY: e.clientY,
              originX: basketOffset.x,
              originY: basketOffset.y,
            };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const d = basketDrag.current;
            if (!d.active || d.pointerId !== e.pointerId) return;
            const dx = e.clientX - d.startX;
            const dy = e.clientY - d.startY;
            if (!d.moved && Math.hypot(dx, dy) > 6) {
              d.moved = true;
            }
            if (d.moved) {
              const minX = -(window.innerWidth - 110);
              const maxX = 12;
              const minY = -(window.innerHeight - 110);
              const maxY = 12;
              setBasketOffset({
                x: Math.min(maxX, Math.max(minX, d.originX + dx)),
                y: Math.min(maxY, Math.max(minY, d.originY + dy)),
              });
            }
          }}
          onPointerUp={(e) => {
            const d = basketDrag.current;
            if (!d.active || d.pointerId !== e.pointerId) return;
            d.active = false;
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
            if (!d.moved) {
              setBasketOpen((v) => !v);
            }
          }}
          onPointerCancel={(e) => {
            const d = basketDrag.current;
            if (d.pointerId === e.pointerId) d.active = false;
          }}
          className={`group relative flex cursor-grab touch-none select-none flex-col items-center rounded-full p-2 transition-transform duration-300 active:cursor-grabbing ${
            dragState.overBasket
              ? 'scale-125 drop-shadow-[0_10px_20px_rgba(180,83,9,0.35)]'
              : justDropped
              ? 'scale-115'
              : dragState.active
              ? 'scale-110'
              : 'scale-100 hover:scale-105'
          }`}
        >
          {/* Item count badge */}
          <span
            className={`absolute right-1.5 top-1.5 z-30 flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-[11px] font-bold shadow-md transition-transform ${
              justDropped ? 'scale-125' : 'scale-100'
            } ${
              basketItems.length > 0
                ? 'bg-terracotta text-ivory'
                : 'bg-charcoal text-ivory'
            }`}
          >
            {basketItems.length}
          </span>

          {/* Realistic Woven Boutique Basket with Visible Garments Inside */}
          <div className="relative h-24 w-32 select-none sm:h-28 sm:w-36">
            {/* Back rim & interior cavity */}
            <svg
              viewBox="0 0 140 108"
              className="pointer-events-none absolute inset-0 h-full w-full drop-shadow-md"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="basket-body-grad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#EADBC6" />
                  <stop offset="50%" stopColor="#D1BA9B" />
                  <stop offset="100%" stopColor="#B0936E" />
                </linearGradient>
                <linearGradient id="basket-rim-grad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#B8814E" />
                  <stop offset="100%" stopColor="#754924" />
                </linearGradient>
                <linearGradient id="basket-inner-grad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#5C4835" />
                  <stop offset="100%" stopColor="#8B7156" />
                </linearGradient>
              </defs>

              {/* Soft floor shadow */}
              <ellipse cx="70" cy="100" rx="46" ry="5.5" fill="rgb(28 25 23 / 0.2)" />

              {/* Carry handle */}
              <g
                className="origin-[70px_38px] transition-transform duration-300"
                style={{
                  transform: dragState.overBasket
                    ? 'translateY(-5px) scaleY(1.07)'
                    : 'none',
                }}
              >
                <path
                  d="M34 38 C36 8, 104 8, 106 38"
                  fill="none"
                  stroke="#3A3028"
                  strokeWidth="4.6"
                  strokeLinecap="round"
                />
                <rect
                  x="53"
                  y="7.5"
                  width="34"
                  height="8"
                  rx="4"
                  fill="#8B5A2B"
                  stroke="#4D2F14"
                  strokeWidth="1"
                />
                <line
                  x1="57"
                  y1="10"
                  x2="83"
                  y2="10"
                  stroke="#D9B68C"
                  strokeOpacity="0.45"
                  strokeWidth="1"
                  strokeLinecap="round"
                />
              </g>

              {/* Open interior cavity */}
              <ellipse cx="70" cy="38" rx="49" ry="10" fill="url(#basket-inner-grad)" />
            </svg>

            {/* Garments peeking out from inside the basket */}
            {basketItems.length > 0 && (
              <div className="pointer-events-none absolute inset-x-4 top-[14%] z-10 flex h-[40%] items-end justify-center overflow-hidden">
                {basketItems.slice(-3).map((entry, idx) => {
                  const img = entry.product?.imageUrl || entry.custom?.imageUrl;
                  if (!img) return null;
                  const tilts = ['-10deg', '4deg', '11deg'];
                  const offsets = ['-12px', '0px', '12px'];
                  return (
                    <img
                      key={entry.id}
                      src={img}
                      alt=""
                      style={{
                        transform: `translateX(${offsets[idx] || '0px'}) rotate(${tilts[idx] || '0deg'})`,
                      }}
                      className="h-12 w-10 object-contain drop-shadow-sm transition-all duration-300 sm:h-14 sm:w-12"
                    />
                  );
                })}
              </div>
            )}

            {/* Front basket wall & woven texture (sits in front of tucked garments) */}
            <svg
              viewBox="0 0 140 108"
              className="pointer-events-none absolute inset-0 z-20 h-full w-full"
              aria-hidden="true"
            >
              {/* Front body */}
              <path
                d="M19 38 C38 46, 102 46, 121 38 L106 89 C104.8 93 101.2 95.5 97 95.5 L43 95.5 C38.8 95.5 35.2 93 34 89 Z"
                fill="url(#basket-body-grad)"
                stroke="#4A3E35"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />

              {/* Woven horizontal bands */}
              <path
                d="M23 51 C44 57, 96 57, 117 51 M26.5 64 C47 69, 93 69, 113.5 64 M30 77 C50 81, 90 81, 110 77"
                fill="none"
                stroke="#6F5B48"
                strokeWidth="1.5"
                strokeOpacity="0.52"
              />
              {/* Woven vertical ribs */}
              <path
                d="M36 42 L41 94 M52 44 L54.5 94 M70 45 L70 94 M88 44 L85.5 94 M104 42 L99 94"
                fill="none"
                stroke="#6F5B48"
                strokeWidth="1.5"
                strokeOpacity="0.52"
              />

              {/* Front curved rim */}
              <path
                d="M16 37 C38 46.5, 102 46.5, 124 37"
                fill="none"
                stroke="url(#basket-rim-grad)"
                strokeWidth="7.5"
                strokeLinecap="round"
              />
              <path
                d="M18 35.8 C40 45, 100 45, 122 35.8"
                fill="none"
                stroke="white"
                strokeOpacity="0.28"
                strokeWidth="1.1"
                strokeLinecap="round"
              />

              {/* Brass rivets */}
              <circle cx="34" cy="39" r="2.2" fill="#D4AF37" stroke="#5C4510" strokeWidth="0.6" />
              <circle cx="106" cy="39" r="2.2" fill="#D4AF37" stroke="#5C4510" strokeWidth="0.6" />
            </svg>
          </div>

          <span className="mt-0.5 rounded-full bg-ivory/90 px-3 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-charcoal shadow-sm backdrop-blur-sm">
            {dragState.overBasket
              ? 'Drop Here'
              : dragState.active
              ? 'Drop in Basket'
              : basketItems.length > 0
              ? `Basket (${basketItems.length})`
              : 'Rail Basket'}
          </span>
        </button>
      </div>
    </div>
  );
}

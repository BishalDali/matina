'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { formatNPR } from '@matina/shared';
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
  const [coarse, setCoarse] = useState(false);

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

  const total = String(garments.length).padStart(2, '0');

  return (
    <ClothingRailHero
      id="featured-rail"
      items={garments}
      hanger={hangerStyle}
      aria-label={heading || 'Featured Collection Rail'}
      autoplay={autoplay}
      maxHeight={maxHeight}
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
                    : 'Hover across the rail to turn each piece forward, or click to take it down.')}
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
                    <p className="shrink-0 text-lg font-semibold text-charcoal">{custom.priceText}</p>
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

            <div className="flex flex-col gap-3 pt-2">
              <Link
                href={`/product/${product!.slug}`}
                onClick={context.close}
                className="w-full bg-terracotta py-3 text-center text-xs font-semibold uppercase tracking-[0.2em] text-ivory transition-colors hover:bg-maroon"
              >
                Select Size &amp; Buy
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
      }}
    />
  );
}

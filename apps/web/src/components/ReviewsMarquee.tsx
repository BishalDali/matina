'use client';

import React, { useEffect, useRef, useState } from 'react';

export interface CustomerReviewItem {
  id: string;
  authorName: string;
  itemLabel?: string | null;
  avatarUrl?: string | null;
  proofImageUrl?: string | null;
  rating: number;
  quote: string;
}

const DEFAULT_REVIEWS: CustomerReviewItem[] = [
  {
    id: 'default-1',
    authorName: 'Manju T.',
    itemLabel: 'Bhairab Oversized Tee',
    rating: 5,
    quote: 'Good quality heavyweight cotton and crisp print. Looks super authentic and holds its shape after washing.',
  },
  {
    id: 'default-2',
    authorName: 'June K.',
    itemLabel: 'Nritya Narsingh Tee',
    rating: 5,
    quote: 'The details were so fine and the colors so accurate. Easily my favourite Nepali streetwear piece.',
  },
  {
    id: 'default-3',
    authorName: 'Lobsang T.',
    itemLabel: 'Custom Hoodie Order',
    rating: 5,
    quote: 'Super happy with my purchase! The fabric weight and fleece warmth exceeded my expectations.',
  },
  {
    id: 'default-4',
    authorName: 'Santosh K.',
    itemLabel: 'Gift Order • Pokhara',
    rating: 5,
    quote: 'Gifted a tee to my sister. Fast delivery even outside Kathmandu Valley and great packaging.',
  },
  {
    id: 'default-5',
    authorName: 'Pragya S.',
    itemLabel: 'Heritage Drop Hoodie',
    rating: 5,
    quote: 'My friend loved the design! Soft inside, clean stitching, and effortless Cash on Delivery.',
  },
];

const AVATAR_COLORS = ['#A3472B', '#7A2E28', '#5E4B3C', '#8C5E3C', '#4A433D'];

function StarRow({ rating, compact = false }: { rating: number; compact?: boolean }) {
  const count = Math.max(1, Math.min(5, rating || 5));
  return (
    <div
      className={`${compact ? '' : 'mt-3'} flex items-center gap-0.5 text-[#D4A351]`}
      aria-label={`${count} out of 5 stars`}
    >
      {Array.from({ length: count }).map((_, idx) => (
        <svg key={idx} viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5">
          <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
        </svg>
      ))}
    </div>
  );
}

export function ReviewsMarquee({ reviews }: { reviews?: CustomerReviewItem[] }) {
  const items = reviews && reviews.length > 0 ? reviews : DEFAULT_REVIEWS;
  const avg =
    items.reduce((sum, r) => sum + (r.rating || 5), 0) / Math.max(1, items.length);
  const track = [...items, ...items];
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [previewReview, setPreviewReview] = useState<CustomerReviewItem | null>(null);
  // Pause the marquee while it is off screen: the masked, endlessly scrolling track costs a
  // steady share of a CPU core to composite even when nobody can see it.
  const sectionRef = useRef<HTMLElement>(null);
  const [onScreen, setOnScreen] = useState(true);
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (entry) setOnScreen(entry.isIntersecting);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!previewReview) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewReview(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewReview]);

  return (
    <section ref={sectionRef} className="relative overflow-hidden border-t border-cream bg-charcoal py-14 text-ivory select-none">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-8 text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-terracotta">
            Worn Across Nepal
          </p>
          <h2 className="mt-1.5 font-serif text-3xl font-medium text-ivory">
            What Our Community Says
          </h2>
        </div>
      </div>

      <div className="relative w-full overflow-hidden py-3 [mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)]">
        <div
          className="flex w-max gap-5 px-4 motion-reduce:animate-none"
          style={{
            animation: `matina-marquee ${Math.max(28, items.length * 7)}s linear infinite`,
            animationPlayState: activeKey || previewReview || !onScreen ? 'paused' : 'running',
          }}
        >
          {track.map((review, idx) => {
            const cardKey = `${review.id}-${idx}`;
            const isActive = activeKey === cardKey;
            const isDimmed = activeKey !== null && !isActive;
            const initial = review.authorName.trim().charAt(0).toUpperCase() || 'M';
            const avatarBg = AVATAR_COLORS[idx % AVATAR_COLORS.length];

            return (
              <article
                key={cardKey}
                tabIndex={0}
                onMouseEnter={() => setActiveKey(cardKey)}
                onMouseLeave={() => setActiveKey((curr) => (curr === cardKey ? null : curr))}
                onPointerDown={() => setActiveKey(cardKey)}
                onPointerUp={() => setActiveKey((curr) => (curr === cardKey ? null : curr))}
                onPointerCancel={() => setActiveKey((curr) => (curr === cardKey ? null : curr))}
                onTouchStart={() => setActiveKey(cardKey)}
                onTouchEnd={() => setActiveKey((curr) => (curr === cardKey ? null : curr))}
                onFocus={() => setActiveKey(cardKey)}
                onBlur={() => setActiveKey((curr) => (curr === cardKey ? null : curr))}
                onClick={() => {
                  if (review.proofImageUrl) setPreviewReview(review);
                }}
                className={`group relative w-[290px] shrink-0 cursor-pointer overflow-hidden rounded-xl border bg-[#26221F] p-5 transition-all duration-300 sm:w-[320px] ${
                  isActive
                    ? 'z-20 scale-[1.04] border-terracotta shadow-[0_14px_34px_rgba(0,0,0,0.45)]'
                    : isDimmed
                    ? 'border-ivory/10 opacity-45'
                    : 'border-ivory/10 opacity-100 hover:border-terracotta'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-3">
                    {review.avatarUrl ? (
                      <img
                        src={review.avatarUrl}
                        alt={review.authorName}
                        loading="lazy"
                        className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-ivory/15"
                      />
                    ) : (
                      <div
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-ivory"
                        style={{ backgroundColor: avatarBg }}
                      >
                        {initial}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ivory">
                        {review.authorName}
                      </p>
                      {review.itemLabel && (
                        <p className="truncate text-xs text-ivory/60">{review.itemLabel}</p>
                      )}
                    </div>
                  </div>
                  {review.proofImageUrl && (
                    <span className="shrink-0 rounded-full border border-ivory/15 bg-ivory/5 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-ivory/75">
                      Photo
                    </span>
                  )}
                </div>

                <StarRow rating={review.rating} />

                <p className="mt-3 text-sm leading-relaxed text-ivory/90">
                  &ldquo;{review.quote}&rdquo;
                </p>

                {review.proofImageUrl && (
                  <div
                    className={`pointer-events-none absolute inset-0 flex flex-col justify-between bg-[#161311]/95 p-3 transition-opacity duration-200 ${
                      isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                    }`}
                  >
                    <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-lg bg-black/30">
                      <img
                        src={review.proofImageUrl}
                        alt={`${review.authorName} review proof`}
                        loading="lazy"
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2 border-t border-ivory/10 pt-2">
                      <span className="truncate text-xs font-semibold text-ivory">
                        {review.authorName}
                      </span>
                      <StarRow rating={review.rating} compact />
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>

      <div className="mt-8 flex justify-center px-4">
        <div className="inline-flex items-center gap-2.5 rounded-full border border-ivory/15 bg-ivory/5 px-5 py-2 text-xs font-medium text-ivory/90">
          <span className="font-semibold text-ivory">{avg.toFixed(1)}</span>
          <span className="flex items-center gap-0.5 text-[#D4A351]">
            {Array.from({ length: 5 }).map((_, i) => (
              <span key={i}>&#9733;</span>
            ))}
          </span>
          <span className="text-ivory/80">Verified Customer Reviews</span>
        </div>
      </div>

      {previewReview?.proofImageUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${previewReview.authorName} review proof`}
          onClick={() => setPreviewReview(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm transition-opacity duration-200"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-2xl overflow-hidden rounded-2xl border border-ivory/15 bg-[#26221F] p-4 shadow-2xl sm:p-6"
          >
            <button
              type="button"
              onClick={() => setPreviewReview(null)}
              aria-label="Close preview"
              className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-ivory/20 bg-charcoal/80 text-sm text-ivory transition-colors hover:border-terracotta hover:bg-terracotta"
            >
              &times;
            </button>

            <div className="flex max-h-[68vh] items-center justify-center overflow-hidden rounded-xl bg-black/40 p-2">
              <img
                src={previewReview.proofImageUrl}
                alt={`${previewReview.authorName} review proof`}
                className="max-h-[64vh] w-auto max-w-full rounded-lg object-contain"
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-ivory/10 pt-3">
              <div>
                <p className="text-sm font-semibold text-ivory">{previewReview.authorName}</p>
                {previewReview.itemLabel && (
                  <p className="text-xs text-ivory/60">{previewReview.itemLabel}</p>
                )}
              </div>
              <StarRow rating={previewReview.rating} compact />
            </div>
            <p className="mt-2 text-sm leading-relaxed text-ivory/90">
              &ldquo;{previewReview.quote}&rdquo;
            </p>
          </div>
        </div>
      )}
    </section>
  );
}

import React from 'react';

export interface CustomerReviewItem {
  id: string;
  authorName: string;
  itemLabel?: string | null;
  avatarUrl?: string | null;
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

const AVATAR_COLORS = ['#D64550', '#B65337', '#2E7D6B', '#5B6C8F', '#8C6239'];

function StarRow({ rating }: { rating: number }) {
  const count = Math.max(1, Math.min(5, rating || 5));
  return (
    <div className="mt-3 flex items-center gap-0.5 text-[#F5B942]" aria-label={`${count} out of 5 stars`}>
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

  return (
    <section className="relative overflow-hidden bg-[#1B2738] py-14 text-white">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-8 text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-[#F5B942]">
            Worn Across Nepal
          </p>
          <h2 className="mt-1.5 font-serif text-3xl font-medium text-white">
            What Our Community Says
          </h2>
        </div>
      </div>

      <div className="relative w-full overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)]">
        <div
          className="flex w-max gap-5 px-4 hover:[animation-play-state:paused] motion-reduce:animate-none"
          style={{
            animation: `matina-marquee ${Math.max(28, items.length * 7)}s linear infinite`,
          }}
        >
          {track.map((review, idx) => {
            const initial = review.authorName.trim().charAt(0).toUpperCase() || 'M';
            const avatarBg = AVATAR_COLORS[idx % AVATAR_COLORS.length];
            return (
              <article
                key={`${review.id}-${idx}`}
                className="w-[290px] shrink-0 rounded-xl border border-white/10 bg-[#253449] p-5 transition-colors duration-200 hover:border-terracotta sm:w-[320px]"
              >
                <div className="flex items-center gap-3">
                  {review.avatarUrl ? (
                    <img
                      src={review.avatarUrl}
                      alt={review.authorName}
                      loading="lazy"
                      className="h-9 w-9 rounded-full object-cover ring-1 ring-white/15"
                    />
                  ) : (
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                      style={{ backgroundColor: avatarBg }}
                    >
                      {initial}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">
                      {review.authorName}
                    </p>
                    {review.itemLabel && (
                      <p className="truncate text-xs text-white/60">{review.itemLabel}</p>
                    )}
                  </div>
                </div>

                <StarRow rating={review.rating} />

                <p className="mt-3 text-sm leading-relaxed text-white/90">
                  &ldquo;{review.quote}&rdquo;
                </p>
              </article>
            );
          })}
        </div>
      </div>

      <div className="mt-9 flex justify-center px-4">
        <a
          href="https://www.google.com/search?q=Matina+Clothing+Nepal+reviews"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2.5 rounded-full border border-white/20 bg-white/5 px-5 py-2 text-xs font-medium text-white/90 transition-colors hover:border-terracotta hover:bg-white/10"
        >
          <span className="font-semibold text-white">{avg.toFixed(1)}</span>
          <span className="flex items-center gap-0.5 text-[#F5B942]">
            {Array.from({ length: 5 }).map((_, i) => (
              <span key={i}>&#9733;</span>
            ))}
          </span>
          <span className="text-white/80">Read every review on Google &nearr;</span>
        </a>
      </div>
    </section>
  );
}

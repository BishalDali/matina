import { apiFetch } from '@/lib/api';

async function loadPage(slug: string) {
  try {
    return await apiFetch<{
      title: string;
      excerpt?: string;
      coverImageUrl?: string | null;
      contentJson?: { body?: string };
    }>(`/storefront/pages/${slug}`);
  } catch {
    return null;
  }
}

export default async function OurStoryPage() {
  const page = await loadPage('our-story');
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <p className="text-xs font-semibold uppercase tracking-[0.25em] text-terracotta">Heritage</p>
      <h1 className="mt-2 font-serif text-4xl font-medium text-charcoal">
        {page?.title || 'Our Story'}
      </h1>
      {page?.excerpt && <p className="mt-4 text-lg text-charcoal/75">{page.excerpt}</p>}
      {page?.coverImageUrl && (
        <div className="mt-8 overflow-hidden border border-cream">
          <img src={page.coverImageUrl} alt={page.title || 'Our Story'} className="w-full object-cover" />
        </div>
      )}
      <div
        className="mt-8 space-y-4 text-sm leading-relaxed text-charcoal/85 [&_a]:text-terracotta [&_a]:underline [&_blockquote]:my-4 [&_blockquote]:border-l-2 [&_blockquote]:border-terracotta [&_blockquote]:pl-4 [&_blockquote]:italic [&_h2]:mt-6 [&_h2]:font-serif [&_h2]:text-2xl [&_h2]:font-medium [&_h3]:mt-4 [&_h3]:font-serif [&_h3]:text-xl [&_h3]:font-medium [&_img]:my-4 [&_img]:max-w-full [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:mb-3 [&_table]:my-4 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-cream [&_td]:px-3 [&_td]:py-1.5 [&_th]:border [&_th]:border-cream [&_th]:bg-stone/40 [&_th]:px-3 [&_th]:py-1.5 [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-6"
        dangerouslySetInnerHTML={{
          __html:
            page?.contentJson?.body ||
            "Matina Clothing was born in the Kathmandu Valley to celebrate Nepal's living culture through contemporary streetwear.",
        }}
      />
    </div>
  );
}

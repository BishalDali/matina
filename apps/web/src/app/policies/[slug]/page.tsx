import { apiFetch } from '@/lib/api';
import { RichHtmlContent } from '@/components/RichHtmlContent';

export default async function PolicyPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  let page: {
    title: string;
    excerpt?: string | null;
    coverImageUrl?: string | null;
    contentJson?: { body?: string };
  } | null = null;
  try {
    page = await apiFetch(`/storefront/pages/${slug}`);
  } catch {
    page = null;
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <h1 className="font-serif text-4xl font-medium text-charcoal">
        {page?.title || slug.replace(/-/g, ' ').toUpperCase()}
      </h1>
      {page?.excerpt && <p className="mt-4 text-lg text-charcoal/75">{page.excerpt}</p>}
      {page?.coverImageUrl && (
        <div className="mt-8 overflow-hidden border border-cream">
          <img src={page.coverImageUrl} alt={page.title || 'Policy'} className="w-full object-cover" />
        </div>
      )}
      <RichHtmlContent
        className="mt-6"
        html={page?.contentJson?.body || '<p>Policy details can be managed from the Admin Dashboard.</p>'}
      />
    </div>
  );
}

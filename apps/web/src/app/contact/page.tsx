import { apiFetch } from '@/lib/api';

export const dynamic = 'force-dynamic';

interface BrandContactInfo {
  contactEmail?: string;
  contactPhone?: string;
  instagramHandle?: string;
  instagramUrl?: string;
  tiktokHandle?: string;
  tiktokUrl?: string;
  address?: string;
  openingHours?: string;
  contactIntro?: string;
}

export default async function ContactPage() {
  let brand: BrandContactInfo = {};
  try {
    const nav = await apiFetch<{ brand?: BrandContactInfo | null }>('/storefront/navigation');
    if (nav?.brand) brand = nav.brand;
  } catch {
    brand = {};
  }

  const email = brand.contactEmail || 'hello@matina.clo';
  const phone = brand.contactPhone || '';
  const igHandle = brand.instagramHandle || '@matina.clo';
  const igUrl =
    brand.instagramUrl ||
    `https://instagram.com/${igHandle.replace(/^@/, '')}`;
  const tiktokHandle = brand.tiktokHandle || '';
  const tiktokUrl =
    brand.tiktokUrl ||
    (tiktokHandle ? `https://www.tiktok.com/@${tiktokHandle.replace(/^@/, '')}` : '');
  const address = brand.address || 'Patan, Lalitpur, Nepal';
  const hours = brand.openingHours || '';
  const intro =
    brand.contactIntro ||
    'Have questions about sizing, an active order, or collaborations? Reach out to our team.';

  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <h1 className="font-serif text-4xl font-medium text-charcoal">Contact Us</h1>
      <p className="mt-3 text-sm text-charcoal/75">{intro}</p>
      <div className="mt-8 space-y-4 border border-cream bg-stone/50 p-6 text-sm">
        <p>
          <strong>Email:</strong>{' '}
          <a href={`mailto:${email}`} className="text-terracotta hover:underline">
            {email}
          </a>
        </p>
        {phone && (
          <p>
            <strong>Phone / WhatsApp:</strong>{' '}
            <a href={`tel:${phone.replace(/\s+/g, '')}`} className="text-terracotta hover:underline">
              {phone}
            </a>
          </p>
        )}
        <p>
          <strong>Instagram:</strong>{' '}
          <a
            href={igUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-terracotta hover:underline"
          >
            {igHandle}
          </a>
        </p>
        {(tiktokHandle || tiktokUrl) && (
          <p>
            <strong>TikTok:</strong>{' '}
            <a
              href={tiktokUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-terracotta hover:underline"
            >
              {tiktokHandle || tiktokUrl}
            </a>
          </p>
        )}
        <p>
          <strong>Studio:</strong> {address}
        </p>
        {hours && (
          <p>
            <strong>Hours:</strong> {hours}
          </p>
        )}
      </div>
    </div>
  );
}

'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Menu, Search, ShoppingBag, User, X, ChevronDown } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useCart } from './CartContext';
import { useCustomerAuth } from './CustomerAuthContext';
import { HangingEvilEye } from './HangingEvilEye';

interface NavData {
  categories: Array<{ id: string; name: string; slug: string }>;
  collections: Array<{ id: string; name: string; slug: string }>;
  announcement: {
    isVisible?: boolean;
    text?: string;
    link?: string;
    backgroundColor?: string;
    textColor?: string;
    isBold?: boolean;
    isItalic?: boolean;
    isUnderline?: boolean;
    textTransform?: 'uppercase' | 'none' | 'capitalize';
    fontSize?: string;
    letterSpacing?: 'normal' | 'wider' | 'widest';
  } | null;
  brand: {
    name?: string;
    desktopLogoUrl?: string;
    mobileLogoUrl?: string;
    svgIconUrl?: string;
  } | null;
}

export function Navbar() {
  const { cart } = useCart();
  const { customer } = useCustomerAuth();
  const router = useRouter();
  const [nav, setNav] = useState<NavData>({
    categories: [],
    collections: [],
    announcement: null,
    brand: null,
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (mobileOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileOpen]);

  useEffect(() => {
    apiFetch<NavData>('/storefront/navigation')
      .then((data) => {
        setNav(data);
        if (data.brand?.svgIconUrl) {
          let link = document.querySelector<HTMLLinkElement>("link[rel='icon']");
          if (!link) {
            link = document.createElement('link');
            link.rel = 'icon';
            document.head.appendChild(link);
          }
          link.href = data.brand.svgIconUrl;
        }
      })
      .catch(() => {});
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      setSearchOpen(false);
      router.push(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  return (
    <>
    <header className="sticky top-0 z-40 border-b border-cream bg-ivory/95 backdrop-blur">
      {nav.announcement?.isVisible && nav.announcement.text && (
        <div
          className={`px-4 py-2 text-center ${nav.announcement.isBold ? 'font-bold' : 'font-normal'} ${
            nav.announcement.isItalic ? 'italic' : ''
          } ${nav.announcement.isUnderline ? 'underline' : ''} ${
            nav.announcement.letterSpacing === 'widest'
              ? 'tracking-widest'
              : nav.announcement.letterSpacing === 'normal'
              ? 'tracking-normal'
              : 'tracking-wider'
          }`}
          style={{
            backgroundColor: nav.announcement.backgroundColor || '#8B3A2B',
            color: nav.announcement.textColor || '#FAF7F2',
            fontSize: nav.announcement.fontSize || '12px',
            textTransform: nav.announcement.textTransform || 'uppercase',
          }}
        >
          {nav.announcement.link ? (
            <Link href={nav.announcement.link} className="hover:opacity-85">
              {nav.announcement.text}
            </Link>
          ) : (
            nav.announcement.text
          )}
        </div>
      )}

      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-4">
          <button
            type="button"
            aria-label="Open menu"
            onClick={() => setMobileOpen(true)}
            className="p-2 text-charcoal lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
          <Link href="/" className="flex items-center gap-2 font-serif text-2xl font-semibold tracking-[0.2em] text-charcoal">
            {nav.brand?.desktopLogoUrl ? (
              <img
                src={nav.brand.desktopLogoUrl}
                alt={nav.brand.name || 'MATINA'}
                className="hidden h-9 w-auto object-contain md:block"
              />
            ) : (
              <span className="hidden items-center gap-2 md:flex">
                {nav.brand?.svgIconUrl && (
                  <img src={nav.brand.svgIconUrl} alt="" className="h-7 w-7 object-contain" />
                )}
                MATINA
              </span>
            )}
            {nav.brand?.mobileLogoUrl || nav.brand?.desktopLogoUrl ? (
              <img
                src={nav.brand.mobileLogoUrl || nav.brand.desktopLogoUrl}
                alt={nav.brand.name || 'MATINA'}
                className="h-7 w-auto object-contain md:hidden"
              />
            ) : (
              <span className="flex items-center gap-1.5 md:hidden">
                {nav.brand?.svgIconUrl && (
                  <img src={nav.brand.svgIconUrl} alt="" className="h-6 w-6 object-contain" />
                )}
                MATINA
              </span>
            )}
          </Link>
        </div>

        <nav className="hidden items-center gap-7 text-sm font-medium tracking-wide text-charcoal lg:flex">
          <Link href="/" className="hover:text-terracotta transition-colors">
            Home
          </Link>

          <div className="group relative py-5">
            <Link href="/shop" className="flex items-center gap-1 hover:text-terracotta">
              Shop <ChevronDown className="h-3.5 w-3.5" />
            </Link>
            <div className="invisible absolute left-0 top-full w-52 border border-cream bg-ivory p-3 shadow-lg opacity-0 transition-all group-hover:visible group-hover:opacity-100">
              <Link href="/shop" className="block px-3 py-1.5 text-sm hover:bg-stone">
                Shop All
              </Link>
              {nav.categories.map((cat) => (
                <Link
                  key={cat.id}
                  href={`/category/${cat.slug}`}
                  className="block px-3 py-1.5 text-sm hover:bg-stone"
                >
                  {cat.name}
                </Link>
              ))}
            </div>
          </div>

          <div className="group relative py-5">
            <span className="flex cursor-pointer items-center gap-1 hover:text-terracotta">
              Collections <ChevronDown className="h-3.5 w-3.5" />
            </span>
            <div className="invisible absolute left-0 top-full w-52 border border-cream bg-ivory p-3 shadow-lg opacity-0 transition-all group-hover:visible group-hover:opacity-100">
              {nav.collections.map((col) => (
                <Link
                  key={col.id}
                  href={`/collections/${col.slug}`}
                  className="block px-3 py-1.5 text-sm hover:bg-stone"
                >
                  {col.name}
                </Link>
              ))}
            </div>
          </div>

          <Link href="/customize" className="font-semibold text-terracotta hover:underline">
            Customize Your Wear
          </Link>
          <Link href="/our-story" className="hover:text-terracotta transition-colors">
            Our Story
          </Link>
          <Link href="/track-order" className="hover:text-terracotta transition-colors">
            Track Order
          </Link>
        </nav>

        <div className="flex items-center gap-3">
          <HangingEvilEye />
          <button
            type="button"
            aria-label="Search"
            onClick={() => setSearchOpen((s) => !s)}
            className="p-2 text-charcoal hover:text-terracotta"
          >
            <Search className="h-5 w-5" />
          </button>

          <Link
            href={customer ? '/account' : '/login'}
            aria-label="Account"
            className="flex items-center gap-1.5 p-2 text-xs font-medium text-charcoal hover:text-terracotta"
          >
            <User className="h-5 w-5" />
            <span className="hidden sm:inline">
              {customer ? customer.fullName.split(' ')[0] : 'Sign In'}
            </span>
          </Link>

          <Link
            href="/cart"
            aria-label="Shopping Bag"
            className="relative flex items-center gap-1.5 p-2 text-charcoal hover:text-terracotta"
          >
            <ShoppingBag className="h-5 w-5" />
            {cart.itemCount > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-terracotta px-1 text-[11px] font-semibold text-ivory">
                {cart.itemCount}
              </span>
            )}
          </Link>
        </div>
      </div>

      {searchOpen && (
        <div className="border-t border-cream bg-stone/60 px-4 py-3">
          <form onSubmit={handleSearch} className="mx-auto flex max-w-2xl gap-2">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tees, Lakhey, hoodies, accessories..."
              className="w-full border border-cream bg-ivory px-4 py-2 text-sm focus:border-terracotta focus:outline-none"
              autoFocus
            />
            <button
              type="submit"
              className="bg-terracotta px-5 py-2 text-xs font-semibold tracking-wider uppercase text-ivory hover:bg-maroon"
            >
              Search
            </button>
          </form>
        </div>
      )}
    </header>

      {mobileOpen && (
        <div className="fixed inset-0 z-[100] flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 flex h-[100dvh] w-80 max-w-[85vw] flex-col overflow-y-auto bg-[#FAF7F2] text-charcoal shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-cream bg-[#FAF7F2] px-6 py-4">
              <span className="font-serif text-xl font-semibold tracking-[0.2em]">MATINA</span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close menu"
                className="rounded p-1.5 text-charcoal hover:bg-stone"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex flex-1 flex-col gap-1 px-4 py-4 text-sm font-medium">
              <Link
                href="/"
                onClick={() => setMobileOpen(false)}
                className="rounded px-3 py-2.5 hover:bg-stone"
              >
                Home
              </Link>
              <Link
                href="/shop"
                onClick={() => setMobileOpen(false)}
                className="rounded px-3 py-2.5 hover:bg-stone"
              >
                Shop All
              </Link>

              <div className="my-2 border-t border-cream pt-3">
                <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-charcoal/55">
                  Categories
                </p>
                <div className="flex flex-col gap-0.5">
                  {nav.categories.map((cat) => (
                    <Link
                      key={cat.id}
                      href={`/category/${cat.slug}`}
                      onClick={() => setMobileOpen(false)}
                      className="rounded px-3 py-2 text-charcoal/85 hover:bg-stone"
                    >
                      {cat.name}
                    </Link>
                  ))}
                </div>
              </div>

              <div className="my-2 border-t border-cream pt-3">
                <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-charcoal/55">
                  Collections
                </p>
                <div className="flex flex-col gap-0.5">
                  {nav.collections.map((col) => (
                    <Link
                      key={col.id}
                      href={`/collections/${col.slug}`}
                      onClick={() => setMobileOpen(false)}
                      className="rounded px-3 py-2 text-charcoal/85 hover:bg-stone"
                    >
                      {col.name}
                    </Link>
                  ))}
                </div>
              </div>

              <div className="my-2 flex flex-col gap-0.5 border-t border-cream pt-3">
                <Link
                  href="/customize"
                  onClick={() => setMobileOpen(false)}
                  className="rounded px-3 py-2.5 font-semibold text-terracotta hover:bg-stone"
                >
                  Customize Your Wear
                </Link>
                <Link
                  href="/our-story"
                  onClick={() => setMobileOpen(false)}
                  className="rounded px-3 py-2 hover:bg-stone"
                >
                  Our Story
                </Link>
                <Link
                  href="/track-order"
                  onClick={() => setMobileOpen(false)}
                  className="rounded px-3 py-2 hover:bg-stone"
                >
                  Track Order
                </Link>
                <Link
                  href="/faq"
                  onClick={() => setMobileOpen(false)}
                  className="rounded px-3 py-2 hover:bg-stone"
                >
                  FAQ &amp; Shipping
                </Link>
                <Link
                  href="/contact"
                  onClick={() => setMobileOpen(false)}
                  className="rounded px-3 py-2 hover:bg-stone"
                >
                  Contact
                </Link>
                <Link
                  href={customer ? '/account' : '/login'}
                  onClick={() => setMobileOpen(false)}
                  className="mt-2 rounded border border-cream bg-white px-3 py-2.5 text-center font-semibold text-charcoal hover:bg-stone"
                >
                  {customer ? `Account (${customer.fullName.split(' ')[0]})` : 'Sign In / Register'}
                </Link>
              </div>
            </nav>
          </div>
        </div>
      )}
    </>
  );
}

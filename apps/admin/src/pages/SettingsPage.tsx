import React, { useEffect, useState } from 'react';
import { adminFetch } from '../lib/api';
import { ImageUploader } from '../components/ImageUploader';

interface BrandInfo {
  name?: string;
  tagline?: string;
  desktopLogoUrl?: string;
  mobileLogoUrl?: string;
  svgIconUrl?: string;
  instagramHandle?: string;
  instagramUrl?: string;
  tiktokHandle?: string;
  tiktokUrl?: string;
  contactEmail?: string;
  contactPhone?: string;
  address?: string;
  openingHours?: string;
  contactIntro?: string;
}

interface AnnouncementBar {
  isVisible?: boolean;
  text?: string;
  link?: string;
  backgroundColor?: string;
  textColor?: string;
  isBold?: boolean;
  isItalic?: boolean;
  isUnderline?: boolean;
  textTransform?: 'uppercase' | 'none' | 'capitalize';
  fontSize?: '11px' | '12px' | '13px' | '14px';
  letterSpacing?: 'normal' | 'wider' | 'widest';
}

export function SettingsPage() {
  const [brand, setBrand] = useState<BrandInfo>({ name: 'Matina Clothing' });
  const [announcement, setAnnouncement] = useState<AnnouncementBar>({
    isVisible: true,
    text: '',
    link: '/shop',
    backgroundColor: '#8B3A2B',
    textColor: '#FAF7F2',
    isBold: false,
    isItalic: false,
    isUnderline: false,
    textTransform: 'uppercase',
    fontSize: '12px',
    letterSpacing: 'wider',
  });
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    adminFetch<Array<{ key: string; valueJson: any }>>('/admin/settings')
      .then((rows) => {
        const b = rows.find((r) => r.key === 'brand_info');
        const a = rows.find((r) => r.key === 'announcement_bar');
        if (b?.valueJson) setBrand(b.valueJson);
        if (a?.valueJson) setAnnouncement(a.valueJson);
      })
      .catch(() => {});
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedMsg('');
    await Promise.all([
      adminFetch('/admin/settings/brand_info', {
        method: 'PUT',
        body: JSON.stringify({ valueJson: brand }),
      }),
      adminFetch('/admin/settings/announcement_bar', {
        method: 'PUT',
        body: JSON.stringify({ valueJson: announcement }),
      }),
    ]);
    setSavedMsg('Settings saved and live on storefront.');
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Brand Logo &amp; Site Settings</h1>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Brand Logos */}
        <div className="border bg-white p-6 space-y-5">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-600">
            Brand Logos &amp; Icon
          </h2>
          <div className="grid gap-6 md:grid-cols-3">
            <ImageUploader
              label="Desktop Logo (PNG/SVG)"
              recommendedSize="240 × 60 px"
              value={brand.desktopLogoUrl || ''}
              onChange={(url) => setBrand({ ...brand, desktopLogoUrl: url })}
            />
            <ImageUploader
              label="Mobile Logo (PNG/SVG)"
              recommendedSize="160 × 44 px"
              value={brand.mobileLogoUrl || ''}
              onChange={(url) => setBrand({ ...brand, mobileLogoUrl: url })}
            />
            <ImageUploader
              label="SVG Icon / Favicon"
              recommendedSize="64 × 64 px (SVG/PNG)"
              value={brand.svgIconUrl || ''}
              onChange={(url) => setBrand({ ...brand, svgIconUrl: url })}
            />
          </div>
        </div>

        {/* Brand Details */}
        <div className="border bg-white p-6 space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-600">
            Brand &amp; Contact Information
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <input
              value={brand.name || ''}
              onChange={(e) => setBrand({ ...brand, name: e.target.value })}
              placeholder="Brand Name"
              className="border px-3 py-2 text-sm"
            />
            <input
              value={brand.tagline || ''}
              onChange={(e) => setBrand({ ...brand, tagline: e.target.value })}
              placeholder="Tagline"
              className="border px-3 py-2 text-sm"
            />
            <input
              value={brand.instagramHandle || ''}
              onChange={(e) => setBrand({ ...brand, instagramHandle: e.target.value })}
              placeholder="Instagram Handle (@matina.clo)"
              className="border px-3 py-2 text-sm"
            />
            <input
              value={brand.instagramUrl || ''}
              onChange={(e) => setBrand({ ...brand, instagramUrl: e.target.value })}
              placeholder="Instagram URL"
              className="border px-3 py-2 text-sm"
            />
            <input
              value={brand.tiktokHandle || ''}
              onChange={(e) => setBrand({ ...brand, tiktokHandle: e.target.value })}
              placeholder="TikTok Handle (@matina.clo)"
              className="border px-3 py-2 text-sm"
            />
            <input
              value={brand.tiktokUrl || ''}
              onChange={(e) => setBrand({ ...brand, tiktokUrl: e.target.value })}
              placeholder="TikTok URL (https://tiktok.com/@...)"
              className="border px-3 py-2 text-sm"
            />
            <input
              value={brand.contactEmail || ''}
              onChange={(e) => setBrand({ ...brand, contactEmail: e.target.value })}
              placeholder="Contact Email"
              className="border px-3 py-2 text-sm"
            />
            <input
              value={brand.contactPhone || ''}
              onChange={(e) => setBrand({ ...brand, contactPhone: e.target.value })}
              placeholder="Contact Phone / WhatsApp"
              className="border px-3 py-2 text-sm"
            />
            <input
              value={brand.address || ''}
              onChange={(e) => setBrand({ ...brand, address: e.target.value })}
              placeholder="Studio / Store Address (e.g. Patan, Lalitpur, Nepal)"
              className="border px-3 py-2 text-sm"
            />
            <input
              value={brand.openingHours || ''}
              onChange={(e) => setBrand({ ...brand, openingHours: e.target.value })}
              placeholder="Support Hours (e.g. Sun–Fri, 10 AM – 6 PM)"
              className="border px-3 py-2 text-sm"
            />
            <input
              value={brand.contactIntro || ''}
              onChange={(e) => setBrand({ ...brand, contactIntro: e.target.value })}
              placeholder="Contact Page Intro Text"
              className="border px-3 py-2 text-sm sm:col-span-2"
            />
          </div>
        </div>

        {/* Announcement Bar */}
        <div className="border bg-white p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-600">
              Announcement Bar
            </h2>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={Boolean(announcement.isVisible)}
                onChange={(e) => setAnnouncement({ ...announcement, isVisible: e.target.checked })}
              />
              Visible
            </label>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <input
              value={announcement.text || ''}
              onChange={(e) => setAnnouncement({ ...announcement, text: e.target.value })}
              placeholder="Announcement text"
              className="border px-3 py-2 text-sm sm:col-span-2"
            />
            <input
              value={announcement.link || ''}
              onChange={(e) => setAnnouncement({ ...announcement, link: e.target.value })}
              placeholder="Link (/shop)"
              className="border px-3 py-2 text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center gap-4 border-t pt-4 text-xs">
            <label className="flex items-center gap-1.5 font-semibold">
              <input
                type="checkbox"
                checked={Boolean(announcement.isBold)}
                onChange={(e) => setAnnouncement({ ...announcement, isBold: e.target.checked })}
              />
              <span className="font-bold">Bold</span>
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={Boolean(announcement.isItalic)}
                onChange={(e) => setAnnouncement({ ...announcement, isItalic: e.target.checked })}
              />
              <span className="italic">Italic</span>
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={Boolean(announcement.isUnderline)}
                onChange={(e) => setAnnouncement({ ...announcement, isUnderline: e.target.checked })}
              />
              <span className="underline">Underline</span>
            </label>

            <select
              value={announcement.textTransform || 'uppercase'}
              onChange={(e) =>
                setAnnouncement({
                  ...announcement,
                  textTransform: e.target.value as AnnouncementBar['textTransform'],
                })
              }
              className="border px-2.5 py-1 text-xs"
            >
              <option value="uppercase">UPPERCASE</option>
              <option value="capitalize">Capitalize</option>
              <option value="none">Normal Case</option>
            </select>

            <select
              value={announcement.fontSize || '12px'}
              onChange={(e) =>
                setAnnouncement({
                  ...announcement,
                  fontSize: e.target.value as AnnouncementBar['fontSize'],
                })
              }
              className="border px-2.5 py-1 text-xs"
            >
              <option value="11px">11px</option>
              <option value="12px">12px</option>
              <option value="13px">13px</option>
              <option value="14px">14px</option>
            </select>

            <select
              value={announcement.letterSpacing || 'wider'}
              onChange={(e) =>
                setAnnouncement({
                  ...announcement,
                  letterSpacing: e.target.value as AnnouncementBar['letterSpacing'],
                })
              }
              className="border px-2.5 py-1 text-xs"
            >
              <option value="normal">Normal Spacing</option>
              <option value="wider">Wide Spacing</option>
              <option value="widest">Widest Spacing</option>
            </select>

            <label className="flex items-center gap-1.5">
              Bg:
              <input
                type="color"
                value={announcement.backgroundColor || '#8B3A2B'}
                onChange={(e) =>
                  setAnnouncement({ ...announcement, backgroundColor: e.target.value })
                }
                className="h-7 w-9 cursor-pointer border p-0.5"
              />
            </label>

            <label className="flex items-center gap-1.5">
              Text:
              <input
                type="color"
                value={announcement.textColor || '#FAF7F2'}
                onChange={(e) => setAnnouncement({ ...announcement, textColor: e.target.value })}
                className="h-7 w-9 cursor-pointer border p-0.5"
              />
            </label>
          </div>

          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
              Live Announcement Bar Preview
            </p>
            <div
              className={`px-4 py-2 text-center ${announcement.isBold ? 'font-bold' : 'font-normal'} ${
                announcement.isItalic ? 'italic' : ''
              } ${announcement.isUnderline ? 'underline' : ''} ${
                announcement.letterSpacing === 'widest'
                  ? 'tracking-widest'
                  : announcement.letterSpacing === 'normal'
                  ? 'tracking-normal'
                  : 'tracking-wider'
              }`}
              style={{
                backgroundColor: announcement.backgroundColor || '#8B3A2B',
                color: announcement.textColor || '#FAF7F2',
                fontSize: announcement.fontSize || '12px',
                textTransform: announcement.textTransform || 'uppercase',
              }}
            >
              {announcement.text || 'Announcement bar preview text'}
            </div>
          </div>
        </div>

        {savedMsg && <p className="text-sm font-medium text-emerald-700">{savedMsg}</p>}

        <button
          type="submit"
          className="bg-terracotta px-8 py-3 text-xs font-semibold uppercase tracking-widest text-ivory"
        >
          Save Settings
        </button>
      </form>
    </div>
  );
}

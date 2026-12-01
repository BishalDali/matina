import React from 'react';

export function FonepayNetworkIcon({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
      <rect width="36" height="36" rx="6" fill="#CE2027" />
      <path
        d="M11 25 A14 14 0 0 1 25 11"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <path
        d="M15 25 A10 10 0 0 1 25 15"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <circle cx="23.5" cy="23.5" r="2.5" fill="#FFFFFF" />
    </svg>
  );
}

export function CheckoutByFonepayLockup() {
  return (
    <div className="inline-flex flex-col items-start select-none py-1">
      <span className="text-[11px] font-medium tracking-tight text-[#0A0D12]">
        Checkout by
      </span>
      <div className="mt-0.5 flex items-center gap-1.5">
        <span className="inline-flex items-center rounded bg-[#CE2027] px-2 py-0.5 text-base font-bold tracking-tight text-white">
          fone
        </span>
        <span className="text-lg font-bold tracking-tight text-[#0A0D12]">pay</span>
      </div>
    </div>
  );
}

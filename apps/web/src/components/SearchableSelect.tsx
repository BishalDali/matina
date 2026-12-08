'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';

export interface SelectOption {
  value: number | string;
  label: string;
}

export function SearchableSelect({
  options,
  value,
  onChange,
  placeholder = 'Select...',
  searchPlaceholder = 'Type to search...',
  disabled = false,
  required = false,
  className = '',
}: {
  options: SelectOption[];
  value: number | string;
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  disabled?: boolean;
  required?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const selectedLabel = useMemo(() => {
    const match = options.find((o) => String(o.value) === String(value));
    return match?.label || '';
  }, [options, value]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.label.toLowerCase().includes(q));
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {required && (
        <input
          tabIndex={-1}
          aria-hidden="true"
          required
          value={value ? String(value) : ''}
          onChange={() => {}}
          className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
        />
      )}
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between border border-cream bg-ivory px-3.5 py-2.5 text-left text-sm text-charcoal disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span className={selectedLabel ? 'truncate text-charcoal' : 'truncate text-charcoal/50'}>
          {selectedLabel || placeholder}
        </span>
        <span className="ml-2 shrink-0 text-[10px] text-charcoal/60">&#9662;</span>
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-40 mt-1 border border-cream bg-white shadow-lg">
          <div className="border-b border-cream p-2">
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full border border-cream bg-ivory px-2.5 py-1.5 text-xs outline-none focus:border-terracotta"
            />
          </div>
          <ul className="max-h-56 overflow-y-auto py-1 text-sm">
            {filtered.length === 0 ? (
              <li className="px-3 py-2 text-xs text-charcoal/50">No matches found</li>
            ) : (
              filtered.map((opt) => {
                const isSelected = String(opt.value) === String(value);
                return (
                  <li key={String(opt.value)}>
                    <button
                      type="button"
                      onClick={() => {
                        onChange(String(opt.value));
                        setOpen(false);
                      }}
                      className={`w-full px-3 py-1.5 text-left text-sm transition-colors hover:bg-stone/60 ${
                        isSelected ? 'bg-stone font-semibold text-terracotta' : 'text-charcoal'
                      }`}
                    >
                      {opt.label}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

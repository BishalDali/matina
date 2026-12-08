import { useEffect, useMemo, useRef, useState } from 'react';

export interface SelectOption {
  value: number | string;
  label: string;
}

export function SearchableSelect({
  options,
  value,
  onChange,
  placeholder = 'Select...',
  searchPlaceholder = 'Search...',
  disabled = false,
  className = '',
}: {
  options: SelectOption[];
  value: number | string;
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  disabled?: boolean;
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
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between border bg-white px-2.5 py-1.5 text-left text-xs text-charcoal disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span className={selectedLabel ? 'truncate text-charcoal' : 'truncate text-gray-400'}>
          {selectedLabel || placeholder}
        </span>
        <span className="ml-2 shrink-0 text-[10px] text-gray-500">&#9662;</span>
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-50 mt-1 border bg-white shadow-lg">
          <div className="border-b p-1.5">
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full border px-2 py-1 text-xs outline-none focus:border-terracotta"
            />
          </div>
          <ul className="max-h-48 overflow-y-auto py-1 text-xs">
            {filtered.length === 0 ? (
              <li className="px-2.5 py-1.5 text-gray-400">No matches</li>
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
                      className={`w-full px-2.5 py-1.5 text-left hover:bg-stone/50 ${
                        isSelected ? 'bg-stone/40 font-semibold text-terracotta' : 'text-charcoal'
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

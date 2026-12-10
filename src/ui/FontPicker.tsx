// src/ui/FontPicker.tsx
import { useEffect, useRef, useState } from 'react';
import { cleanFamilyName } from '../lib/edit-values';
import { searchGoogleFonts } from '../lib/google-fonts';
import { isTrusted } from '../lib/trust';

export type FontSourceOption = 'page' | 'google' | 'local';

export interface FontOption {
  family: string;
  source: FontSourceOption;
}

export interface FontPickerProps {
  current: string;
  pageFamilies: string[];
  localFamilies: string[] | null;
  canListLocal: boolean;
  disabled: boolean;
  autoFocus?: boolean;
  onPreview: (option: FontOption | null) => void;
  onPick: (option: FontOption) => void;
  onListLocal: () => void;
}

const CAP = 20;
const SOURCE_LABEL: Record<FontSourceOption, string> = { page: 'page', google: 'Google', local: 'local' };

// Names the font field cannot write (for example non-Latin names) are hidden, not listed as dead rows.
const filter = (names: string[], q: string) =>
  names.filter((n) => cleanFamilyName(n) !== null && n.toLowerCase().includes(q)).slice(0, CAP);

export function FontPicker({
  current,
  pageFamilies,
  localFamilies,
  canListLocal,
  disabled,
  autoFocus,
  onPreview,
  onPick,
  onListLocal,
}: FontPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const onPreviewRef = useRef(onPreview);
  onPreviewRef.current = onPreview;
  const q = query.trim().toLowerCase();

  const groups: { title: string; options: FontOption[] }[] = [
    { title: 'On this page', options: filter(pageFamilies, q).map((family) => ({ family, source: 'page' })) },
    { title: 'Google Fonts', options: searchGoogleFonts(q, CAP).map((f) => ({ family: f.family, source: 'google' })) },
    { title: 'Local', options: filter(localFamilies ?? [], q).map((family) => ({ family, source: 'local' })) },
  ];
  const all = groups.flatMap((g) => g.options);
  const typed = cleanFamilyName(query);
  const typedOption: FontOption | null =
    typed && !all.some((o) => o.family.toLowerCase() === typed.toLowerCase()) ? { family: typed, source: 'local' } : null;
  const first = all[0] ?? typedOption;

  const close = () => {
    setOpen(false);
    setQuery('');
  };
  const pick = (option: FontOption) => {
    onPick(option);
    close();
  };

  // A trusted pointer press outside the picker closes the list and ends any preview.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const root = rootRef.current;
      if (!root || !isTrusted(e) || e.composedPath().includes(root)) return;
      onPreviewRef.current(null);
      setOpen(false);
      setQuery('');
    };
    window.addEventListener('pointerdown', onDown, true);
    return () => window.removeEventListener('pointerdown', onDown, true);
  }, [open]);

  const row = (option: FontOption, text: string) => (
    <button
      key={`${option.source}:${option.family}`}
      type="button"
      role="option"
      aria-selected={false}
      aria-label={text}
      onMouseEnter={() => onPreview(option)}
      onClick={() => pick(option)}
      className="flex w-full items-center justify-between px-2.5 py-1.5 text-left text-[13px] hover:bg-sky-500/10"
    >
      <span className="truncate">{text}</span>
      <span className="ml-2 flex-none text-[10px] text-neutral-500">{SOURCE_LABEL[option.source]}</span>
    </button>
  );

  return (
    <div
      ref={rootRef}
      className="relative"
      data-own-escape={open ? '' : undefined}
      onKeyDown={(e) => {
        // Escape belongs to the open list: close it only, not the drawer around it.
        if (open && e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          onPreview(null);
          close();
        }
      }}
    >
      <button
        type="button"
        aria-label="Font family"
        aria-expanded={open}
        disabled={disabled}
        autoFocus={autoFocus}
        onClick={() => (open ? close() : setOpen(true))}
        className="flex h-[30px] w-full items-center justify-between rounded-md border border-neutral-200 bg-white px-2 text-xs font-semibold disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-950"
      >
        <span className="truncate">{current}</span>
        <span className="text-neutral-500">▾</span>
      </button>
      {open && (
        <div className="absolute left-0 right-0 top-[34px] z-10 rounded-lg border border-neutral-300 bg-white shadow-xl dark:border-neutral-700 dark:bg-neutral-900">
          <div className="border-b border-neutral-200 p-2 dark:border-neutral-800">
            <input
              aria-label="Search fonts"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && first) {
                  e.preventDefault();
                  pick(first);
                }
              }}
              className="h-[30px] w-full rounded-md border border-neutral-200 bg-white px-2 text-xs outline-none focus:outline focus:outline-2 focus:outline-sky-500 dark:border-neutral-700 dark:bg-neutral-950"
            />
          </div>
          <div role="listbox" aria-label="Fonts" onMouseLeave={() => onPreview(null)} className="max-h-64 overflow-y-auto py-1">
            {groups.map(
              (g) =>
                g.options.length > 0 && (
                  <div key={g.title}>
                    <div className="px-2.5 pb-1 pt-2 text-[10px] font-semibold text-neutral-500">{g.title}</div>
                    {g.options.map((o) => row(o, o.family))}
                  </div>
                ),
            )}
            {typedOption && row(typedOption, `Use “${typedOption.family}” as local font`)}
          </div>
          {canListLocal && localFamilies === null && (
            <div className="flex items-center justify-between border-t border-neutral-200 p-2 dark:border-neutral-800">
              <button
                type="button"
                onClick={onListLocal}
                className="h-[30px] rounded-md border border-neutral-200 px-2.5 text-[11px] font-medium dark:border-neutral-700"
              >
                Show local fonts
              </button>
              <span className="text-[10px] text-neutral-500">Chrome asks for permission</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

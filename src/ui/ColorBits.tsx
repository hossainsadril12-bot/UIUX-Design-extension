import { Fragment, useEffect, useState } from 'react';
import { copyText } from '../lib/clipboard';
import { toRgbString } from '../lib/color';
import { COLOR_FORMATS, type ColorFormat } from '../lib/color-format';
import { isTrusted } from '../lib/trust';
import type { ColorFormats, RGBA } from '../lib/types';
import { CopyValue } from './CopyValue';

export function Swatch({ rgba, size = 20 }: { rgba: RGBA; size?: number }) {
  return (
    <span
      className="relative inline-block shrink-0 overflow-hidden rounded border border-black/10 dark:border-white/15"
      style={{
        width: size,
        height: size,
        backgroundImage: 'conic-gradient(#ccc 25%, #fff 0 50%, #ccc 0 75%, #fff 0)',
        backgroundSize: '8px 8px',
      }}
    >
      <span className="absolute inset-0" style={{ backgroundColor: toRgbString(rgba) }} />
    </span>
  );
}

export function FormatList({ formats }: { formats: ColorFormats }) {
  const rows: [string, string][] = [
    ['HEX', formats.hex],
    ['RGB', formats.rgb],
    ['HSL', formats.hsl],
    ['OKLCH', formats.oklch],
  ];
  return (
    <dl className="mt-1 grid grid-cols-[44px_1fr] items-center gap-x-2 gap-y-0.5">
      {rows.map(([name, value]) => (
        <Fragment key={name}>
          <dt className="text-neutral-500">{name}</dt>
          <dd>
            <CopyValue value={value} />
          </dd>
        </Fragment>
      ))}
    </dl>
  );
}

const FORMAT_LABEL: Record<ColorFormat, string> = { hex: 'HEX', rgb: 'RGB', hsl: 'HSL', oklch: 'OKLCH' };

/** One tab bar that picks the format every colour box shows. */
export function FormatTabs({ value, onChange }: { value: ColorFormat; onChange: (format: ColorFormat) => void }) {
  return (
    <div
      role="group"
      aria-label="Colour format"
      className="flex gap-0.5 rounded-md border border-neutral-200 bg-neutral-50 p-0.5 dark:border-neutral-700 dark:bg-neutral-950"
    >
      {COLOR_FORMATS.map((f) => (
        <button
          key={f}
          type="button"
          aria-pressed={f === value}
          onClick={(e) => {
            if (isTrusted(e.nativeEvent)) onChange(f);
          }}
          className={`h-[22px] rounded px-1.5 text-[10px] tracking-wide ${
            f === value
              ? 'bg-white font-semibold text-neutral-900 shadow-sm dark:bg-neutral-700 dark:text-white'
              : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
          }`}
        >
          {FORMAT_LABEL[f]}
        </button>
      ))}
    </div>
  );
}

function useCopied(): [boolean, (text: string) => void] {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1200);
    return () => clearTimeout(timer);
  }, [copied]);
  return [copied, (text) => void copyText(text).then((ok) => ok && setCopied(true))];
}

export interface ColorBoxProps {
  label: string;
  property: string;
  /** null draws the empty dashed swatch (transparent background). */
  rgba: RGBA | null;
  /** Shown in the box and copied on click. */
  value: string;
  edited: boolean;
  /** Present only for editable roles: the swatch becomes a button that opens the drawer. */
  onSwatch?: () => void;
  swatchLabel?: string;
  locked?: boolean;
  variable?: string | null;
}

export function ColorBox({ label, property, rgba, value, edited, onSwatch, swatchLabel, locked, variable }: ColorBoxProps) {
  const [copied, copy] = useCopied();
  const [varCopied, copyVar] = useCopied();
  const swatch = rgba ? (
    <Swatch rgba={rgba} size={18} />
  ) : (
    <span aria-hidden="true" className="inline-block h-[18px] w-[18px] rounded border border-dashed border-neutral-400" />
  );
  const cell = 'flex w-8 flex-none items-center justify-center border-r border-neutral-200 dark:border-neutral-700';
  return (
    <div data-edited={edited ? 'true' : undefined} className="flex flex-col gap-1">
      <div className={`truncate text-[11px] ${edited ? 'font-medium text-sky-600 dark:text-sky-400' : 'text-neutral-500 dark:text-neutral-400'}`}>
        {label}
        {edited && ' ●'}
        <span className="font-normal text-neutral-400 dark:text-neutral-500"> · {property}</span>
      </div>
      <div
        className={`flex h-8 items-stretch overflow-hidden rounded-md border bg-white dark:bg-neutral-950 ${
          edited ? 'border-sky-500' : 'border-neutral-200 dark:border-neutral-700'
        }`}
      >
        {onSwatch ? (
          <button
            type="button"
            aria-label={swatchLabel}
            disabled={locked}
            onClick={(e) => {
              if (isTrusted(e.nativeEvent)) onSwatch();
            }}
            className={`${cell} hover:bg-neutral-100 disabled:opacity-50 dark:hover:bg-neutral-800`}
          >
            {swatch}
          </button>
        ) : (
          <span className={cell}>{swatch}</span>
        )}
        <button
          type="button"
          aria-label={`Copy ${value}`}
          onClick={(e) => {
            if (isTrusted(e.nativeEvent)) copy(value);
          }}
          className="flex min-w-0 flex-1 items-center gap-2 px-2.5 text-left hover:bg-neutral-50 dark:hover:bg-neutral-900"
        >
          <span className="truncate font-mono text-xs">{value}</span>
          <span className="ml-auto flex-none text-[11px] text-neutral-400">{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      {variable && (
        <button
          type="button"
          aria-label={`Copy var(${variable})`}
          onClick={(e) => {
            if (isTrusted(e.nativeEvent)) copyVar(`var(${variable})`);
          }}
          className="flex h-[26px] items-center gap-1.5 rounded-md border border-dashed border-neutral-300 px-2 text-left hover:bg-neutral-50 dark:border-neutral-700 dark:hover:bg-neutral-900"
        >
          <span className="text-[10px] text-neutral-500">VAR</span>
          <span className="truncate font-mono text-[11px]">{varCopied ? 'Copied' : `var(${variable})`}</span>
        </button>
      )}
    </div>
  );
}

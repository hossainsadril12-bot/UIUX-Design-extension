import { useEffect, useState } from 'react';
import { copyText } from '../../lib/clipboard';
import type { ColorFormat } from '../../lib/color-format';
import { buildCssVariables } from '../../lib/scan/css-export';
import { isTrusted } from '../../lib/trust';
import type { RGBA } from '../../lib/types';
import { FormatTabs } from '../ColorBits';
import { ContrastBox } from './ContrastBox';
import { PaletteList } from './PaletteList';
import { ScaleChips } from './ScaleChips';
import { TypeStyleList } from './TypeStyleList';
import type { PageScan } from './usePageScan';

export interface PageTabProps {
  scan: PageScan;
  colorFormat: ColorFormat;
  onColorFormat: (f: ColorFormat) => void;
  /** Elements to outline on the page; null clears. */
  onHighlight: (elements: readonly Element[] | null) => void;
  /** For tests: page host name and today's date. */
  host?: string;
  today?: () => string;
}

interface Pick {
  key: string;
  color: RGBA;
}

const pad = (n: number) => String(n).padStart(2, '0');
const localDate = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const num = (n: number) => n.toLocaleString('en-US');
const btn =
  'rounded border border-neutral-200 px-2 py-0.5 text-[11px] text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800';

export function PageTab({ scan, colorFormat, onColorFormat, onHighlight, host, today }: PageTabProps) {
  const [picks, setPicks] = useState<Pick[]>([]);
  const [copied, setCopied] = useState(false);
  const { status, start } = scan;

  useEffect(() => {
    if (status === 'idle') start();
    // Once on mount only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1200);
    return () => clearTimeout(timer);
  }, [copied]);

  const toggleCompare = (key: string, color: RGBA) =>
    setPicks((prev) => {
      if (prev.some((p) => p.key === key)) return prev.filter((p) => p.key !== key);
      return [...prev, { key, color }].slice(-2);
    });

  if (status === 'error') {
    return (
      <div className="flex flex-col gap-2 p-3 text-[11px] text-neutral-700 dark:text-neutral-300">
        <div>Could not scan this page.</div>
        <div>
          <button
            type="button"
            className={btn}
            onClick={(e) => {
              if (isTrusted(e.nativeEvent)) start();
            }}
          >
            Rescan
          </button>
        </div>
      </div>
    );
  }

  if (status === 'scanning' || (status === 'idle' && !scan.data)) {
    const { done, total } = scan.progress;
    return (
      <div className="flex flex-col gap-2 p-3 text-[11px] text-neutral-700 dark:text-neutral-300">
        <div>Scanning page…</div>
        <div
          role="progressbar"
          aria-label="Scan progress"
          aria-valuemin={0}
          aria-valuenow={done}
          aria-valuemax={total}
          className="h-1.5 overflow-hidden rounded bg-neutral-200 dark:bg-neutral-700"
        >
          <div className="h-full bg-sky-500" style={{ width: total > 0 ? `${Math.min(100, (done / total) * 100)}%` : '0%' }} />
        </div>
        <div className="text-neutral-500 dark:text-neutral-400">{`${num(done)} of ${num(total)} elements`}</div>
        <div>
          <button
            type="button"
            className={btn}
            onClick={(e) => {
              if (isTrusted(e.nativeEvent)) scan.cancel();
            }}
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  const { data, palette } = scan;
  if (!data || !palette) return <div className="p-3 text-[11px] text-neutral-500 dark:text-neutral-400">No scan yet</div>;

  const time = new Date(data.result.finishedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
  const first = picks[0];
  const second = picks[1];

  return (
    <div className="flex flex-col gap-3 p-3">
      <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
        <span>
          {`${num(data.result.done)} elements · ${time}`}
          {status === 'cancelled' && ' · Scan cancelled: partial results'}
        </span>
        <button
          type="button"
          className={btn}
          onClick={(e) => {
            if (isTrusted(e.nativeEvent)) start();
          }}
        >
          Rescan
        </button>
      </div>
      <FormatTabs value={colorFormat} onChange={onColorFormat} />
      <PaletteList
        palette={palette}
        format={colorFormat}
        mergeDeltaE={scan.mergeDeltaE}
        onMergeDeltaE={scan.setMergeDeltaE}
        onHighlight={onHighlight}
        selectedKeys={picks.map((p) => p.key)}
        onToggleCompare={toggleCompare}
      />
      {first && second && (
        <ContrastBox
          first={first.color}
          second={second.color}
          format={colorFormat}
          onSwap={() => setPicks([second, first])}
          onClose={() => setPicks([])}
        />
      )}
      <TypeStyleList rows={data.typeStyles} onHighlight={onHighlight} />
      <ScaleChips spacing={data.spacing} radius={data.radius} onHighlight={onHighlight} />
      <button
        type="button"
        className={`${btn} w-full py-1`}
        onClick={(e) => {
          if (!isTrusted(e.nativeEvent)) return;
          const text = buildCssVariables({
            host: host ?? location.hostname,
            date: (today ?? localDate)(),
            palette,
            typeStyles: data.typeStyles,
            spacing: data.spacing,
            radius: data.radius,
            format: colorFormat,
          });
          void copyText(text).then((ok) => ok && setCopied(true));
        }}
      >
        {copied ? 'Copied' : 'Copy as CSS variables'}
      </button>
    </div>
  );
}

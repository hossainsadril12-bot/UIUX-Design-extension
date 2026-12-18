import { formatAs, toRgbString } from '../../lib/color';
import type { ColorFormat } from '../../lib/color-format';
import { compareColors } from '../../lib/scan/compare';
import { isTrusted } from '../../lib/trust';
import type { RGBA } from '../../lib/types';

function Badge({ label, pass }: { label: string; pass: boolean }) {
  return (
    <span
      className={`rounded px-1 py-0.5 text-[10px] ${
        pass
          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
          : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
      }`}
    >
      {`${label} ${pass ? 'pass' : 'fail'}`}
    </span>
  );
}

export interface ContrastBoxProps {
  first: RGBA;
  second: RGBA;
  format: ColorFormat;
  onSwap: () => void;
  onClose: () => void;
}

export function ContrastBox({ first, second, format, onSwap, onClose }: ContrastBoxProps) {
  const r = compareColors(first, second);
  const btn = 'rounded px-1.5 text-[10px] text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800';
  return (
    <section aria-label="Contrast" className="flex flex-col gap-1.5 rounded-md border border-neutral-200 p-2 dark:border-neutral-700">
      <div className="flex items-center gap-2">
        <span
          className="flex h-8 w-10 items-center justify-center rounded border border-black/10 text-[13px] font-semibold dark:border-white/15"
          style={{ color: toRgbString(first), background: toRgbString(second) }}
        >
          Aa
        </span>
        <span className="flex-1 text-[13px] font-semibold text-neutral-900 dark:text-neutral-100">{`${r.ratio.toFixed(2)} : 1`}</span>
        <button
          type="button"
          className={btn}
          onClick={(e) => {
            if (isTrusted(e.nativeEvent)) onSwap();
          }}
        >
          Swap
        </button>
        <button
          type="button"
          aria-label="Close compare"
          className={btn}
          onClick={(e) => {
            if (isTrusted(e.nativeEvent)) onClose();
          }}
        >
          ×
        </button>
      </div>
      <div className="truncate font-mono text-[10px] text-neutral-500 dark:text-neutral-400">{`${formatAs(first, format)} on ${formatAs(second, format)}`}</div>
      <div className="flex flex-wrap gap-1">
        <Badge label="AA" pass={r.aa} />
        <Badge label="AA large" pass={r.aaLarge} />
        <Badge label="AAA" pass={r.aaa} />
      </div>
    </section>
  );
}

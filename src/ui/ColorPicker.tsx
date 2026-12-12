import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { formatAs, hsvToRgb, parseCssColor, rgbToHsv, toHex, type ColorFormat, type HSVA } from '../lib/color';
import { isTrusted } from '../lib/trust';
import type { RGBA } from '../lib/types';
import { Swatch } from './ColorBits';

export interface ColorPickerProps {
  value: RGBA;
  swatches: RGBA[];
  disabled: boolean;
  onChange: (c: RGBA) => void;
  /** Omitted when the browser has no EyeDropper (Firefox): the button is hidden. */
  onEyedropper?: () => Promise<RGBA | null>;
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const fieldClass =
  'h-[30px] rounded-md border border-neutral-200 bg-white px-2 font-mono text-xs outline-none focus:outline focus:outline-2 focus:outline-sky-500 disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-950';

export function ColorPicker({ value, swatches, disabled, onChange, onEyedropper }: ColorPickerProps) {
  const [hsv, setHsv] = useState<HSVA>(() => rgbToHsv(value));
  const [format, setFormat] = useState<ColorFormat>('hex');
  const [draft, setDraft] = useState<string | null>(null);
  const liveDraft = useRef<string | null>(null);
  const dragging = useRef(false);
  const lastHex = useRef(toHex(value));
  // An eyedropper result that lands after unmount (drawer closed mid-pick) is dropped.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    const hex = toHex(value);
    if (hex !== lastHex.current) {
      lastHex.current = hex;
      setHsv(rgbToHsv(value));
    }
  }, [value]);

  const emit = (next: HSVA) => {
    if (disabled) return;
    setHsv(next);
    const rgba = hsvToRgb(next);
    lastHex.current = toHex(rgba);
    onChange(rgba);
  };
  const emitRgba = (c: RGBA) => {
    if (disabled) return;
    setHsv(rgbToHsv(c));
    lastHex.current = toHex(c);
    onChange(c);
  };

  const fromPointer = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    emit({ ...hsv, s: clamp01((e.clientX - rect.left) / rect.width), v: clamp01(1 - (e.clientY - rect.top) / rect.height) });
  };

  const onSquareKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowLeft: [-0.01, 0], ArrowRight: [0.01, 0], ArrowUp: [0, 0.01], ArrowDown: [0, -0.01] }[e.key];
    if (!step) return;
    e.preventDefault();
    emit({ ...hsv, s: clamp01(hsv.s + (step[0] ?? 0)), v: clamp01(hsv.v + (step[1] ?? 0)) });
  };

  const updateDraft = (v: string | null) => {
    liveDraft.current = v;
    setDraft(v);
  };
  const commitDraft = () => {
    const text = liveDraft.current;
    if (text === null) return;
    const parsed = parseCssColor(text);
    updateDraft(null);
    if (parsed) emitRgba(parsed);
  };

  const endDrag = () => {
    dragging.current = false;
  };

  const current = hsvToRgb(hsv);
  const pure = toHex(hsvToRgb({ h: hsv.h, s: 1, v: 1, a: 1 }));

  return (
    <div className="flex flex-col gap-2.5">
      <div
        aria-label="Saturation and brightness"
        role="slider"
        aria-valuetext={`${Math.round(hsv.s * 100)}% saturation, ${Math.round(hsv.v * 100)}% brightness`}
        aria-valuenow={Math.round(hsv.s * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-disabled={disabled}
        tabIndex={disabled ? -1 : 0}
        onKeyDown={onSquareKey}
        onPointerDown={(e) => {
          if (disabled || !isTrusted(e.nativeEvent)) return;
          dragging.current = true;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          fromPointer(e);
        }}
        onPointerMove={(e) => {
          if (dragging.current && isTrusted(e.nativeEvent)) fromPointer(e);
        }}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={endDrag}
        className="relative h-[150px] cursor-crosshair rounded-md outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500"
        style={{ background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, ${pure})` }}
      >
        <span
          className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.3)]"
          style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%` }}
        />
      </div>
      <input
        type="range"
        aria-label="Hue"
        min={0}
        max={360}
        value={Math.round(hsv.h)}
        disabled={disabled}
        onChange={(e) => emit({ ...hsv, h: Number(e.target.value) })}
        className="pl-range h-2.5 w-full appearance-none rounded-full"
        style={{ background: 'linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)' }}
      />
      <input
        type="range"
        aria-label="Alpha"
        min={0}
        max={100}
        value={Math.round(hsv.a * 100)}
        disabled={disabled}
        onChange={(e) => emit({ ...hsv, a: Number(e.target.value) / 100 })}
        className="pl-range h-2.5 w-full appearance-none rounded-full"
        style={{
          background: `linear-gradient(to right, transparent, ${toHex({ ...current, a: 1 })}), conic-gradient(#ccc 25%, #fff 0 50%, #ccc 0 75%, #fff 0) 0 0 / 8px 8px`,
        }}
      />
      <div className="flex gap-1.5">
        <select
          aria-label="Color format"
          value={format}
          disabled={disabled}
          onChange={(e) => {
            setFormat(e.target.value as ColorFormat);
            updateDraft(null);
          }}
          className={fieldClass}
        >
          <option value="hex">HEX</option>
          <option value="rgb">RGB</option>
          <option value="hsl">HSL</option>
          <option value="oklch">OKLCH</option>
        </select>
        <input
          aria-label="Color value"
          value={draft ?? formatAs(current, format)}
          disabled={disabled}
          onChange={(e) => updateDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitDraft();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              updateDraft(null);
              e.currentTarget.blur();
            }
          }}
          onBlur={commitDraft}
          className={`${fieldClass} min-w-0 flex-1`}
        />
      </div>
      <div className="flex items-center justify-between">
        {swatches.length > 0 ? <span className="text-[11px] text-neutral-500">On this element</span> : <span />}
        {onEyedropper && (
          <button
            type="button"
            aria-label="Pick a color from the page"
            disabled={disabled}
            onClick={async (e) => {
              if (!isTrusted(e.nativeEvent)) return;
              let picked: RGBA | null = null;
              try {
                picked = await onEyedropper();
              } catch {
                picked = null;
              }
              if (picked && mounted.current) emitRgba(picked);
            }}
            className="h-[30px] w-[30px] rounded-md border border-neutral-200 text-neutral-600 disabled:opacity-50 dark:border-neutral-700 dark:text-neutral-300"
          >
            ⌖
          </button>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {swatches.map((c, i) => (
          <button
            key={`${toHex(c)}:${i}`}
            type="button"
            aria-label={`Use color ${toHex(c)}`}
            disabled={disabled}
            onClick={() => emitRgba(c)}
            className="rounded disabled:opacity-50"
          >
            <Swatch rgba={c} />
          </button>
        ))}
      </div>
    </div>
  );
}

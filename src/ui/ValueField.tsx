import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { nudgeValue } from '../lib/edit-values';
import { isTrusted } from '../lib/trust';

export interface ValueFieldProps {
  label: string;
  display: string;
  number: number;
  step: number;
  edited: boolean;
  disabled: boolean;
  autoFocus?: boolean;
  /** Label above the box (panel layout); the label stays the scrub handle. */
  stacked?: boolean;
  /** Shown inside the box after the value, for example a unit or the rem value. */
  suffix?: ReactNode;
  parse: (typed: string) => string | null;
  toValue: (n: number) => string | null;
  onCommit: (cssValue: string) => void;
}

export function ValueField({
  label,
  display,
  number,
  step,
  edited,
  disabled,
  autoFocus,
  stacked = false,
  suffix,
  parse,
  toValue,
  onCommit,
}: ValueFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  // Mirrors draft synchronously so blur right after Escape sees the cleared value.
  const liveDraft = useRef<string | null>(null);
  // last: the value written by the previous scrub step; unchanged steps are skipped.
  const scrub = useRef<{ x: number; start: number; last: string | null } | null>(null);

  const commit = (value: string | null) => {
    if (value !== null && !disabled) onCommit(value);
  };
  const commitDraft = () => {
    const typed = liveDraft.current;
    liveDraft.current = null;
    setDraft(null);
    if (typed !== null) commit(parse(typed));
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitDraft();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      liveDraft.current = null;
      setDraft(null);
      e.currentTarget.blur();
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      liveDraft.current = null;
      setDraft(null);
      commit(toValue(nudgeValue(number, e.key === 'ArrowUp' ? 1 : -1, e.shiftKey, step)));
    }
  };

  const labelEl = (
    <span
      className={`flex-none cursor-ew-resize select-none ${stacked ? 'text-[11px]' : 'text-[10px]'} ${
        stacked && edited ? 'font-medium text-sky-600 dark:text-sky-400' : 'text-neutral-500'
      }`}
      onPointerDown={(e) => {
        if (disabled || !isTrusted(e.nativeEvent)) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture?.(e.pointerId);
        scrub.current = { x: e.clientX, start: number, last: toValue(number) };
      }}
      onPointerMove={(e) => {
        const s = scrub.current;
        if (!s || !isTrusted(e.nativeEvent)) return;
        const next = toValue(Math.round((s.start + Math.round(e.clientX - s.x) * step) * 1000) / 1000);
        if (next === s.last) return;
        s.last = next;
        commit(next);
      }}
      onPointerUp={() => {
        scrub.current = null;
      }}
      onPointerCancel={() => {
        scrub.current = null;
      }}
    >
      {label}
      {stacked && edited && ' ●'}
    </span>
  );
  const field = (
    <input
      aria-label={label}
      inputMode="decimal"
      autoFocus={autoFocus}
      disabled={disabled}
      data-edited={edited ? 'true' : 'false'}
      value={draft ?? display}
      onChange={(e) => {
        liveDraft.current = e.target.value;
        setDraft(e.target.value);
      }}
      onKeyDown={onKeyDown}
      onBlur={commitDraft}
      className={`w-full min-w-0 bg-transparent font-mono text-xs outline-none disabled:opacity-60 ${edited ? 'font-semibold text-sky-600 dark:text-sky-400' : ''}`}
    />
  );
  const boxClass = `flex h-[30px] min-w-0 ${stacked ? '' : 'flex-1 '}items-center gap-1.5 rounded-md border bg-white px-2 focus-within:outline focus-within:outline-2 focus-within:outline-sky-500 dark:bg-neutral-950 ${
    stacked && edited ? 'border-sky-500' : 'border-neutral-200 dark:border-neutral-700'
  }`;

  if (!stacked) {
    return (
      <label className={boxClass}>
        {labelEl}
        {field}
        {suffix}
      </label>
    );
  }
  return (
    <div className="flex min-w-0 flex-col gap-1">
      {labelEl}
      <label className={boxClass}>
        {field}
        {suffix}
      </label>
    </div>
  );
}

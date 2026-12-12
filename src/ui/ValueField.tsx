import { useRef, useState, type KeyboardEvent } from 'react';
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

  return (
    <label className="flex h-[30px] min-w-0 flex-1 items-center gap-1.5 rounded-md border border-neutral-200 bg-white px-2 focus-within:outline focus-within:outline-2 focus-within:outline-sky-500 dark:border-neutral-700 dark:bg-neutral-950">
      <span
        className="flex-none cursor-ew-resize select-none text-[10px] text-neutral-500"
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
      </span>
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
    </label>
  );
}

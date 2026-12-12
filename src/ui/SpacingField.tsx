import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { clampSpacing, nudge, parseLength, type SpacingProp } from '../lib/style-edit';
import { formatNumber } from '../lib/units';

export interface SpacingFieldProps {
  label: string;
  property: SpacingProp;
  value: number;
  edited: boolean;
  rootFontSize: number;
  prefix?: ReactNode;
  onCommit: (px: number) => void;
  disabled?: boolean;
}

export function SpacingField({ label, property, value, edited, rootFontSize, prefix, onCommit, disabled }: SpacingFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const liveDraft = useRef<string | null>(null);
  const shown = draft ?? formatNumber(value);

  const commitPx = (px: number) => {
    const next = clampSpacing(property, px);
    if (next !== value) onCommit(next);
  };

  const commitDraft = () => {
    const typed = liveDraft.current;
    if (typed === null) return;
    liveDraft.current = null;
    const px = parseLength(typed, rootFontSize);
    setDraft(null);
    if (px !== null) commitPx(px);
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
      const base = (liveDraft.current !== null ? parseLength(liveDraft.current, rootFontSize) : null) ?? value;
      liveDraft.current = null;
      setDraft(null);
      commitPx(nudge(base, e.key === 'ArrowUp' ? 1 : -1, e.shiftKey));
    }
  };

  return (
    <label className="flex h-[30px] min-w-0 flex-1 items-center gap-1.5 rounded-md border border-neutral-200 bg-white px-2 focus-within:outline focus-within:outline-2 focus-within:outline-sky-500 hover:border-neutral-400 dark:border-neutral-700 dark:bg-neutral-950">
      {prefix !== undefined && <span className="flex-none text-[10px] text-neutral-500">{prefix}</span>}
      <input
        aria-label={label}
        inputMode="decimal"
        data-edited={edited ? 'true' : 'false'}
        value={shown}
        disabled={disabled}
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

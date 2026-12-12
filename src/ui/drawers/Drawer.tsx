import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { findSameStyle, type MatchKind } from '../../lib/match';
import { isTrusted } from '../../lib/trust';

export type Scope = 'this' | 'same';

export interface DrawerProps {
  title: string;
  scope: Scope;
  /** null until the same-style scan has run. */
  matchCount: number | null;
  locked: boolean;
  resetDisabled: boolean;
  onScope: (scope: Scope) => void;
  onReset: () => void;
  onClose: () => void;
  children: ReactNode;
}

export interface SameStyle {
  /** Number of matches once the deferred scan has run, else null. */
  count: number | null;
  /** The frozen match set; scans on first call (for this element, kind and host) and caches. */
  get: () => Element[];
}

/** Lazy same-style matches: no scan during render; the count is filled in after paint. */
export function useSameStyle(element: Element | null, kind: MatchKind, host: Element | null): SameStyle {
  const cache = useRef<{ element: Element; kind: MatchKind; host: Element | null; list: Element[] } | null>(null);
  const get = useCallback(() => {
    if (!element) return [];
    const c = cache.current;
    if (c && c.element === element && c.kind === kind && c.host === host) return c.list;
    const view = element.ownerDocument.defaultView ?? window;
    const list = findSameStyle(element, kind, { exclude: host, getStyle: (el) => view.getComputedStyle(el) });
    cache.current = { element, kind, host, list };
    return list;
  }, [element, kind, host]);
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    setCount(null);
    if (!element) return;
    const timer = setTimeout(() => setCount(get().length), 0);
    return () => clearTimeout(timer);
  }, [get, element]);
  return { count, get };
}

const segment = (on: boolean) =>
  `flex-1 px-2 py-1.5 text-[11px] font-medium disabled:opacity-50 ${on ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900' : 'text-neutral-600 dark:text-neutral-300'}`;
const footerButton =
  'h-9 flex-1 rounded-md border border-neutral-300 bg-white font-medium disabled:opacity-40 dark:border-neutral-700 dark:bg-neutral-950';

export function Drawer({ title, scope, matchCount, locked, resetDisabled, onScope, onReset, onClose, children }: DrawerProps) {
  return (
    <div
      onKeyDown={(e) => {
        // Bubbles here after a field's own Escape handling (draft revert, blur); a popover
        // that owns Escape (the font list) stops propagation so only it closes.
        if (e.key === 'Escape' && isTrusted(e.nativeEvent)) {
          e.preventDefault();
          onClose();
        }
      }}
      className="flex flex-col rounded-xl border border-neutral-200 bg-white font-sans text-xs text-neutral-900 shadow-2xl dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100">
      <header className="flex items-center justify-between border-b border-neutral-200 px-3 py-2 dark:border-neutral-800">
        <span className="text-[13px] font-semibold">{title}</span>
        <button type="button" aria-label="Close drawer" onClick={onClose} className="h-7 w-7 rounded-md text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800">
          ✕
        </button>
      </header>
      <div className="flex flex-col gap-3 p-3">{children}</div>
      <div className="flex flex-col gap-2 border-t border-neutral-200 p-3 dark:border-neutral-800">
        <div className="text-[11px] font-semibold text-neutral-500">Apply to</div>
        <div className="flex overflow-hidden rounded-md border border-neutral-200 dark:border-neutral-700" role="group" aria-label="Apply to">
          <button type="button" aria-pressed={scope === 'this'} disabled={locked} onClick={() => onScope('this')} className={segment(scope === 'this')}>
            This element
          </button>
          <button type="button" aria-pressed={scope === 'same'} disabled={locked} onClick={() => onScope('same')} className={segment(scope === 'same')}>
            {matchCount === null ? 'Same style' : `Same style · ${matchCount}`}
          </button>
        </div>
        <div className="flex gap-2">
          <button type="button" disabled={locked || resetDisabled} onClick={onReset} className={footerButton}>
            Reset
          </button>
          <button type="button" onClick={onClose} className="h-9 flex-1 rounded-md bg-neutral-900 font-medium text-white dark:bg-neutral-100 dark:text-neutral-900">
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

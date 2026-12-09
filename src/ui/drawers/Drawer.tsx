import { useMemo, type ReactNode } from 'react';
import { findSameStyle, type MatchKind } from '../../lib/match';

export type Scope = 'this' | 'same';

export interface DrawerProps {
  title: string;
  scope: Scope;
  matchCount: number;
  locked: boolean;
  resetDisabled: boolean;
  onScope: (scope: Scope) => void;
  onReset: () => void;
  onClose: () => void;
  children: ReactNode;
}

/** Frozen target set: recomputed only when element, kind or scope change. */
export function useScopeTargets(element: Element, kind: MatchKind, scope: Scope, host: Element | null): Element[] {
  return useMemo(() => {
    if (scope === 'this') return [element];
    const view = element.ownerDocument.defaultView ?? window;
    return findSameStyle(element, kind, { exclude: host, getStyle: (el) => view.getComputedStyle(el) });
  }, [element, kind, scope, host]);
}

const segment = (on: boolean) =>
  `flex-1 px-2 py-1.5 text-[11px] font-medium disabled:opacity-50 ${on ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900' : 'text-neutral-600 dark:text-neutral-300'}`;
const footerButton =
  'h-9 flex-1 rounded-md border border-neutral-300 bg-white font-medium disabled:opacity-40 dark:border-neutral-700 dark:bg-neutral-950';

export function Drawer({ title, scope, matchCount, locked, resetDisabled, onScope, onReset, onClose, children }: DrawerProps) {
  return (
    <div className="flex flex-col rounded-xl border border-neutral-200 bg-white font-sans text-xs text-neutral-900 shadow-2xl dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100">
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
            {`Same style · ${matchCount}`}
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

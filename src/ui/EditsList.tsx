import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { elementLabel } from '../lib/element-tree';
import type { EditStore } from '../lib/style-edit';
import { isTrusted } from '../lib/trust';

export function EditsList({ edits, locked }: { edits: EditStore; locked: boolean }) {
  useSyncExternalStore(edits.subscribe, edits.version);
  const [open, setOpen] = useState(false);
  const items = edits.list();
  const rootRef = useRef<HTMLDivElement>(null);

  // A trusted pointer press outside the list closes it.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const root = rootRef.current;
      if (root && isTrusted(e) && !e.composedPath().includes(root)) setOpen(false);
    };
    window.addEventListener('pointerdown', onDown, true);
    return () => window.removeEventListener('pointerdown', onDown, true);
  }, [open]);

  return (
    <div
      ref={rootRef}
      className="relative flex-1"
      data-own-escape={open ? '' : undefined}
      onKeyDown={(e) => {
        if (open && e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          setOpen(false);
        }
      }}
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="h-9 w-full rounded-md border border-neutral-300 bg-white font-medium dark:border-neutral-700 dark:bg-neutral-950"
      >
        {`Edits · ${items.length}`}
      </button>
      {open && (
        <ul className="absolute bottom-[42px] left-0 z-10 max-h-60 w-[280px] overflow-y-auto rounded-lg border border-neutral-300 bg-white py-1 shadow-xl dark:border-neutral-700 dark:bg-neutral-900">
          {items.length === 0 && <li className="px-2.5 py-1.5 text-neutral-500">No edits yet.</li>}
          {items.map((s) => {
            const target = s.count === 1 ? elementLabel(s.element) : `${s.count} elements`;
            return (
              <li key={s.id} className="flex items-center justify-between gap-2 px-2.5 py-1.5">
                <span className="truncate font-mono text-[11px]">{`${s.property} ${s.value} · ${target}`}</span>
                <button
                  type="button"
                  aria-label={`Reset ${s.property} ${s.value}`}
                  disabled={locked}
                  onClick={() => edits.resetEdit(s.id)}
                  className="rounded px-1 text-neutral-500 hover:bg-neutral-100 disabled:opacity-40 dark:hover:bg-neutral-800"
                >
                  ↺
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

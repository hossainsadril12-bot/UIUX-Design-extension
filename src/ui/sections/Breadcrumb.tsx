import { Fragment, useRef } from 'react';
import type { Crumb } from '../../lib/types';

export interface BreadcrumbProps {
  crumbs: Crumb[];
  onSelect: (el: Element) => void;
  onWheelStep: (direction: 'parent' | 'child') => void;
}

export function Breadcrumb({ crumbs, onSelect, onWheelStep }: BreadcrumbProps) {
  const lastStep = useRef(0);
  return (
    <nav
      aria-label="Element path"
      title="Scroll here to move to the parent or child"
      onWheel={(e) => {
        const now = performance.now();
        if (e.deltaY === 0 || now - lastStep.current < 150) return;
        lastStep.current = now;
        onWheelStep(e.deltaY < 0 ? 'parent' : 'child');
      }}
      className="flex flex-wrap items-center gap-0.5 px-3 py-2 font-mono text-[11px]"
    >
      {crumbs.map((crumb, i) => {
        const isLast = i === crumbs.length - 1;
        return (
          <Fragment key={i}>
            {i > 0 && <span className="text-neutral-400">›</span>}
            <button
              type="button"
              onClick={() => onSelect(crumb.element)}
              className={
                isLast
                  ? 'rounded px-0.5 font-semibold text-sky-600 dark:text-sky-400'
                  : 'rounded px-0.5 text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100'
              }
            >
              {crumb.label}
            </button>
          </Fragment>
        );
      })}
    </nav>
  );
}

import type { ReactNode } from 'react';

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="border-t border-neutral-200 px-3 py-2.5 dark:border-neutral-800">
      <div className="mb-2 flex min-h-[24px] items-center justify-between gap-2">
        <h3 className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

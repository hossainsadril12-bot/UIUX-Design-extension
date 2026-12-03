import type { ReactNode } from 'react';

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-neutral-200 px-3 py-2.5 dark:border-neutral-800">
      <h3 className="mb-2 text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">{title}</h3>
      {children}
    </section>
  );
}

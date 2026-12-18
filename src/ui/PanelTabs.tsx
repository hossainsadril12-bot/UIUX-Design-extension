import { isTrusted } from '../lib/trust';

export type PanelTab = 'element' | 'page';

const TABS: { id: PanelTab; label: string }[] = [
  { id: 'element', label: 'Element' },
  { id: 'page', label: 'Page' },
];

export function PanelTabs({ tab, onTab }: { tab: PanelTab; onTab: (t: PanelTab) => void }) {
  return (
    <div role="tablist" aria-label="Panel view" className="flex gap-1 border-b border-neutral-200 px-3 dark:border-neutral-800">
      {TABS.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={t.id === tab}
          onClick={(e) => {
            if (isTrusted(e.nativeEvent) && t.id !== tab) onTab(t.id);
          }}
          className={`-mb-px border-b-2 px-2 py-1.5 text-[11px] ${
            t.id === tab
              ? 'border-sky-500 font-semibold text-neutral-900 dark:text-white'
              : 'border-transparent text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

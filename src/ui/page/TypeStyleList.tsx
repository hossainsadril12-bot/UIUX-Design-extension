import { typeStyleCss, typeStyleLabel, type TypeStyleRow } from '../../lib/scan/type-styles';
import { ScanRow } from './ScanRow';

export function TypeStyleList({ rows, onHighlight }: { rows: readonly TypeStyleRow[]; onHighlight: (e: readonly Element[] | null) => void }) {
  return (
    <section className="flex flex-col gap-1">
      <h3 className="text-[11px] font-semibold text-neutral-700 dark:text-neutral-300">Type styles</h3>
      {rows.length === 0 && <p className="text-[11px] text-neutral-500 dark:text-neutral-400">None found</p>}
      {rows.map((row) => (
        <ScanRow
          key={typeStyleCss(row)}
          elements={row.elements}
          copyValue={typeStyleCss(row)}
          onHighlight={onHighlight}
          className="w-full rounded px-1 py-0.5"
        >
          <span title={row.tag} className="w-12 shrink-0 truncate text-[10px] font-semibold uppercase text-neutral-500 dark:text-neutral-400">{row.tag}</span>
          <span title={typeStyleLabel(row)} className="min-w-0 flex-1 truncate">{typeStyleLabel(row)}</span>
          <span className="shrink-0 text-neutral-500 dark:text-neutral-400">{row.count}</span>
        </ScanRow>
      ))}
    </section>
  );
}

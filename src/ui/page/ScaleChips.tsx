import type { ScaleChip } from '../../lib/scan/scales';
import { ScanRow } from './ScanRow';

function Chips({ title, chips, onHighlight }: { title: string; chips: readonly ScaleChip[]; onHighlight: (e: readonly Element[] | null) => void }) {
  return (
    <section className="flex flex-col gap-1">
      <h3 className="text-[11px] font-semibold text-neutral-700 dark:text-neutral-300">{title}</h3>
      {chips.length === 0 ? (
        <p className="text-[11px] text-neutral-500 dark:text-neutral-400">None found</p>
      ) : (
        <div className="flex flex-wrap gap-1">
          {chips.map((chip) => (
            <ScanRow
              key={chip.value}
              elements={chip.elements}
              copyValue={chip.value}
              onHighlight={onHighlight}
              className="rounded border border-neutral-200 px-1.5 py-0.5 font-mono dark:border-neutral-700"
            >
              <span>{chip.value.replace(/px$/, '')}</span>{' '}
              <span className="text-[10px] text-neutral-500 dark:text-neutral-400">{chip.count}</span>
            </ScanRow>
          ))}
        </div>
      )}
    </section>
  );
}

export function ScaleChips({ spacing, radius, onHighlight }: { spacing: readonly ScaleChip[]; radius: readonly ScaleChip[]; onHighlight: (e: readonly Element[] | null) => void }) {
  return (
    <>
      <Chips title="Spacing" chips={spacing} onHighlight={onHighlight} />
      <Chips title="Radius" chips={radius} onHighlight={onHighlight} />
    </>
  );
}

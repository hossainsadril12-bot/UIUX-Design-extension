import { useId, useState } from 'react';
import { formatAs } from '../../lib/color';
import type { ColorFormat } from '../../lib/color-format';
import { isMergeDeltaE } from '../../lib/scan/merge-delta';
import { PALETTE_GROUPS, type Palette, type PaletteGroup, type PaletteRow } from '../../lib/scan/palette';
import { isTrusted } from '../../lib/trust';
import type { RGBA } from '../../lib/types';
import { ScanRow } from './ScanRow';

const GROUP_LABEL: Record<PaletteGroup, string> = { accent: 'Accent', text: 'Text', background: 'Background', border: 'Border' };

export interface PaletteListProps {
  palette: Palette;
  format: ColorFormat;
  mergeDeltaE: number;
  onMergeDeltaE: (value: number) => void;
  onHighlight: (elements: readonly Element[] | null) => void;
  selectedKeys: readonly string[];
  onToggleCompare: (key: string, color: RGBA) => void;
}

const dot = (c: RGBA) => (
  <span className="inline-block h-4 w-4 shrink-0 rounded border border-neutral-300 dark:border-white/15" style={{ background: formatAs(c, 'rgb') }} />
);

export function PaletteList({ palette, format, mergeDeltaE, onMergeDeltaE, onHighlight, selectedKeys, onToggleCompare }: PaletteListProps) {
  const inputId = useId();
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const toggleOpen = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const renderRow = (group: PaletteGroup, row: PaletteRow) => {
    const id = `${group}:${row.key}`;
    const merged = row.variants.length > 1;
    const expanded = open.has(id);
    const title =
      group === 'accent'
        ? Object.entries(row.roleCounts)
            .map(([role, n]) => `${role} ${n}`)
            .join(' · ')
        : undefined;
    return (
      <div key={id} className="flex flex-col gap-0.5">
        <div className="flex items-center gap-1">
          <ScanRow
            elements={row.elements}
            copyValue={formatAs(row.lead, format)}
            onHighlight={onHighlight}
            onShiftClick={() => onToggleCompare(row.key, row.lead)}
            selected={selectedKeys.includes(row.key)}
            title={title}
            className="flex-1 rounded px-1 py-0.5"
          >
            {dot(row.lead)}
            <span className="font-mono">{formatAs(row.lead, format)}</span>
            {row.varName && <span className="min-w-0 truncate text-neutral-500 dark:text-neutral-400">{row.varName}</span>}
            <span className="ml-auto text-neutral-500 dark:text-neutral-400">{row.count}</span>
          </ScanRow>
          {merged && (
            <button
              type="button"
              aria-label={expanded ? 'Hide variants' : 'Show variants'}
              aria-expanded={expanded}
              onClick={(e) => {
                if (isTrusted(e.nativeEvent)) toggleOpen(id);
              }}
              className="h-5 w-5 shrink-0 rounded text-[10px] text-neutral-500 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
            >
              {expanded ? '▾' : '▸'}
            </button>
          )}
        </div>
        {merged &&
          expanded &&
          row.variants.map((v) => (
            <ScanRow
              key={v.key}
              elements={v.elements}
              copyValue={formatAs(v.color, format)}
              onHighlight={onHighlight}
              onShiftClick={() => onToggleCompare(v.key, v.color)}
              selected={selectedKeys.includes(v.key)}
              className="ml-5 rounded px-1 py-0.5"
            >
              {dot(v.color)}
              <span className="font-mono">{formatAs(v.color, format)}</span>
              <span className="text-neutral-500 dark:text-neutral-400">{`ΔE ${v.deltaE.toFixed(1)}`}</span>
              <span className="ml-auto text-neutral-500 dark:text-neutral-400">{v.count}</span>
            </ScanRow>
          ))}
      </div>
    );
  };

  return (
    <section className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <h3 className="text-[11px] font-semibold text-neutral-700 dark:text-neutral-300">Palette</h3>
        <label htmlFor={inputId} className="flex items-center gap-1 text-[10px] text-neutral-500 dark:text-neutral-400">
          Merge ΔE
          <input
            id={inputId}
            type="number"
            min={0}
            max={10}
            step={0.5}
            value={mergeDeltaE}
            onChange={(e) => {
              if (!isTrusted(e.nativeEvent)) return;
              const v = parseFloat(e.target.value);
              if (isMergeDeltaE(v)) onMergeDeltaE(v);
            }}
            className="h-5 w-12 rounded border border-neutral-200 bg-white px-1 text-[11px] text-neutral-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
          />
        </label>
      </div>
      {PALETTE_GROUPS.map((group) =>
        palette[group].length === 0 ? null : (
          <div key={group} className="flex flex-col gap-0.5">
            <h4 className="text-[10px] font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">{GROUP_LABEL[group]}</h4>
            {palette[group].map((row) => renderRow(group, row))}
          </div>
        ),
      )}
    </section>
  );
}

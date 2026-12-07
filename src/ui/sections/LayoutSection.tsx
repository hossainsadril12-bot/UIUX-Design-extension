import { useState, type ReactNode } from 'react';
import { copyText } from '../../lib/clipboard';
import { SIDE_ORDER, type Side, type SiblingGap } from '../../lib/measure';
import { buildCss, type EditStore, type SpacingProp } from '../../lib/style-edit';
import type { BoxModel, LayoutInfo } from '../../lib/types';
import { edgesShorthand, formatNumber, formatPx, pxToRem } from '../../lib/units';
import { CopyValue } from '../CopyValue';
import { Section } from '../Section';
import { SpacingField } from '../SpacingField';

export interface LayoutSectionProps {
  element: Element;
  box: BoxModel;
  layout: LayoutInfo;
  rootFontSize: number;
  gaps: SiblingGap[];
  edits: EditStore;
}

const ARROW: Record<Side, string> = { top: '↑', bottom: '↓', right: '→', left: '←' };
const EDGE_SIDES = ['top', 'right', 'bottom', 'left'] as const;
const PREFIX = { top: 'T', right: 'R', bottom: 'B', left: 'L' } as const;

const footerButton =
  'h-9 flex-1 rounded-md border border-neutral-300 bg-white font-medium disabled:opacity-40 dark:border-neutral-700 dark:bg-neutral-950';

function Label({ children }: { children: ReactNode }) {
  return <div className="mb-1.5 text-[11px] text-neutral-500 dark:text-neutral-400">{children}</div>;
}

export function LayoutSection({ element, box, layout, rootFontSize, gaps, edits }: LayoutSectionProps) {
  const [eachSide, setEachSide] = useState(false);
  const { padding, margin, border } = box;
  const differ = padding.left !== padding.right || padding.top !== padding.bottom;
  const fourPadding = eachSide || differ;

  const commit = (props: SpacingProp[]) => (px: number) => {
    for (const p of props) edits.apply(element, p, `${formatNumber(px)}px`);
  };
  const field = (property: SpacingProp, label: string, value: number, prefix?: ReactNode, writes = [property]) => (
    <SpacingField
      key={label}
      label={label}
      property={property}
      value={value}
      edited={writes.some((p) => edits.isEdited(element, p))}
      rootFontSize={rootFontSize}
      prefix={prefix}
      onCommit={commit(writes)}
    />
  );

  const view = element.ownerDocument.defaultView ?? window;
  const css = buildCss(edits.changes(element), (p) => view.getComputedStyle(element).getPropertyValue(p));
  const bySide = new Map(gaps.map((g) => [g.side, g]));
  const hasBorder = EDGE_SIDES.some((s) => border[s] > 0);

  return (
    <Section title="Layout">
      <div className="-mt-7 mb-3 flex justify-end gap-2 font-mono text-[11px] text-neutral-600 dark:text-neutral-300">
        <span>{`${formatNumber(box.width)} × ${formatNumber(box.height)} · ${layout.label}`}</span>
        {edits.isEdited(element) && <span className="font-sans text-sky-600 dark:text-sky-400">edited</span>}
      </div>

      <div className="mb-4">
        <Label>Padding</Label>
        <div className="flex gap-1.5">
          {fourPadding ? (
            <div className="grid flex-1 grid-cols-2 gap-1.5">
              {EDGE_SIDES.map((s) => field(`padding-${s}`, `padding ${s}`, padding[s], PREFIX[s]))}
            </div>
          ) : (
            <>
              {field('padding-left', 'padding horizontal', padding.left, '↔', ['padding-left', 'padding-right'])}
              {field('padding-top', 'padding vertical', padding.top, '↕', ['padding-top', 'padding-bottom'])}
            </>
          )}
          <button
            type="button"
            aria-label="Edit each side"
            aria-pressed={fourPadding}
            title={differ ? 'Sides differ' : 'Edit each side'}
            disabled={differ}
            onClick={() => setEachSide((v) => !v)}
            className="h-[30px] w-[30px] flex-none rounded-md border border-neutral-200 text-neutral-500 disabled:opacity-40 dark:border-neutral-700"
          >
            ⬚
          </button>
        </div>
      </div>

      <div className="mb-4">
        <Label>Margin</Label>
        <div className="grid grid-cols-2 gap-1.5">
          {EDGE_SIDES.map((s) => field(`margin-${s}`, `margin ${s}`, margin[s], PREFIX[s]))}
        </div>
      </div>

      {layout.kind !== 'other' && (
        <div className="mb-4">
          <Label>Gap</Label>
          <div className="flex gap-1.5">
            {field('column-gap', 'column gap', layout.columnGap, '↔')}
            {field('row-gap', 'row gap', layout.rowGap, '↕')}
          </div>
        </div>
      )}

      {hasBorder && (
        <div className="mb-4 flex items-center gap-2">
          <span className="text-[11px] text-neutral-500">Border</span>
          <CopyValue value={edgesShorthand(border, formatPx)} />
        </div>
      )}

      <div className="mb-4">
        <Label>Spacing to siblings</Label>
        <div className="grid grid-cols-2 gap-1.5">
          {SIDE_ORDER.map((side) => {
            const g = bySide.get(side);
            if (!g) {
              return (
                <div key={side} className="flex h-11 items-center rounded-md border border-dashed border-neutral-200 px-2.5 text-[11px] text-neutral-500 dark:border-neutral-700">
                  {`${ARROW[side]} none`}
                </div>
              );
            }
            return (
              <button
                key={side}
                type="button"
                title={`${pxToRem(g.gap, rootFontSize)} · click to copy`}
                onClick={() => void copyText(formatPx(g.gap))}
                className="flex h-11 flex-col justify-center rounded-md border border-neutral-200 bg-white px-2.5 text-left dark:border-neutral-700 dark:bg-neutral-950"
              >
                <span className="truncate text-[11px] text-neutral-500">{`${ARROW[side]} ${g.label}`}</span>
                <span className="font-mono text-xs font-semibold">{formatPx(g.gap)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {css && (
        <pre className="mb-2 whitespace-pre-wrap rounded-md border border-neutral-200 bg-white px-2.5 py-2 font-mono text-[11px] dark:border-neutral-700 dark:bg-neutral-950">
          {css}
        </pre>
      )}
      <div className="flex gap-2">
        <button type="button" className={footerButton} disabled={!edits.isEdited(element)} onClick={() => edits.reset(element)}>
          Reset
        </button>
        <button type="button" className={footerButton} disabled={edits.editedCount() === 0} onClick={() => edits.resetAll()}>
          Reset all
        </button>
        <button
          type="button"
          disabled={!css}
          onClick={() => void copyText(css)}
          className="h-9 flex-[1.4] rounded-md bg-neutral-900 font-medium text-white disabled:opacity-40 dark:bg-neutral-100 dark:text-neutral-900"
        >
          Copy CSS
        </button>
      </div>
    </Section>
  );
}

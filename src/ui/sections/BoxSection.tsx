import type { ReactNode } from 'react';
import type { BoxModel, Edges } from '../../lib/types';
import { edgesShorthand, formatNumber, formatPx, pxToRem } from '../../lib/units';
import { CopyValue } from '../CopyValue';
import { Section } from '../Section';

const edgeText = (n: number) => (n === 0 ? '–' : formatNumber(n));

function Layer({
  name,
  edges,
  className,
  children,
}: {
  name: string;
  edges: Edges;
  className: string;
  children: ReactNode;
}) {
  return (
    <div className={`relative rounded border px-7 py-5 text-center font-mono text-[10px] ${className}`}>
      <span className="absolute left-1.5 top-0.5 font-sans text-neutral-500">{name}</span>
      <span className="absolute left-1/2 top-0.5 -translate-x-1/2">{edgeText(edges.top)}</span>
      <span className="absolute right-1.5 top-1/2 -translate-y-1/2">{edgeText(edges.right)}</span>
      <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2">{edgeText(edges.bottom)}</span>
      <span className="absolute left-1.5 top-1/2 -translate-y-1/2">{edgeText(edges.left)}</span>
      {children}
    </div>
  );
}

export function BoxSection({ box, rootFontSize }: { box: BoxModel; rootFontSize: number }) {
  const contentWidth = box.width - box.border.left - box.border.right - box.padding.left - box.padding.right;
  const contentHeight = box.height - box.border.top - box.border.bottom - box.padding.top - box.padding.bottom;
  const rem = (n: number) => pxToRem(n, rootFontSize);
  const rows: [string, Edges][] = [
    ['Margin', box.margin],
    ['Border', box.border],
    ['Padding', box.padding],
  ];

  return (
    <Section title="Box">
      <div className="mb-2 flex items-center gap-3">
        <span className="text-neutral-500">W</span>
        <CopyValue value={formatPx(box.width)} />
        <span className="text-neutral-500">H</span>
        <CopyValue value={formatPx(box.height)} />
      </div>
      <Layer name="margin" edges={box.margin} className="border-dashed border-orange-400 bg-orange-400/10">
        <Layer name="border" edges={box.border} className="border-yellow-400 bg-yellow-300/10">
          <Layer name="padding" edges={box.padding} className="border-green-500 bg-green-400/10">
            <div className="rounded bg-sky-400/25 px-2 py-1">
              {`${formatNumber(Math.max(0, contentWidth))} × ${formatNumber(Math.max(0, contentHeight))}`}
            </div>
          </Layer>
        </Layer>
      </Layer>
      <dl className="mt-2 grid grid-cols-[56px_1fr] items-center gap-x-2 gap-y-0.5">
        {rows.map(([name, edges]) => (
          <div key={name} className="contents">
            <dt className="text-neutral-500">{name}</dt>
            <dd className="flex flex-wrap gap-1">
              <CopyValue value={edgesShorthand(edges, formatPx)} />
              <CopyValue value={edgesShorthand(edges, rem)} />
            </dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}

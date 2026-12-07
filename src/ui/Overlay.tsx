import { useEffect, useMemo, useState } from 'react';
import { getBoxModel, getBoxRects } from '../lib/box-model';
import { measureBetween, siblingGaps } from '../lib/measure';
import type { Edges, RectLike } from '../lib/types';
import { formatNumber } from '../lib/units';
import { Redlines } from './Redlines';

const MARGIN_COLOR = 'rgba(246, 178, 107, 0.55)';
const BORDER_COLOR = 'rgba(255, 229, 153, 0.65)';
const PADDING_COLOR = 'rgba(147, 196, 125, 0.55)';
const CONTENT_COLOR = 'rgba(111, 168, 220, 0.55)';

const place = (r: RectLike) => ({ top: r.top, left: r.left, width: r.width, height: r.height });

function useViewportTick(enabled: boolean): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let frame = 0;
    const bump = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setTick((t) => t + 1));
    };
    window.addEventListener('scroll', bump, true);
    window.addEventListener('resize', bump);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', bump, true);
      window.removeEventListener('resize', bump);
    };
  }, [enabled]);
  return tick;
}

function Ring({ rect, edges, color }: { rect: RectLike; edges: Edges; color: string }) {
  return (
    <div
      className="absolute box-border border-solid"
      style={{
        ...place(rect),
        borderColor: color,
        borderTopWidth: Math.max(0, edges.top),
        borderRightWidth: Math.max(0, edges.right),
        borderBottomWidth: Math.max(0, edges.bottom),
        borderLeftWidth: Math.max(0, edges.left),
      }}
    />
  );
}

function SizeLabel({ rect }: { rect: DOMRect }) {
  const top = rect.top >= 24 ? rect.top - 22 : rect.bottom + 4;
  return (
    <div
      className="absolute whitespace-nowrap rounded bg-neutral-900 px-1.5 py-0.5 font-mono text-[11px] text-white shadow"
      style={{ top, left: Math.max(4, rect.left) }}
    >
      {formatNumber(rect.width)} × {formatNumber(rect.height)}
    </div>
  );
}

function BoxOverlay({ element }: { element: Element }) {
  if (!element.isConnected) return null;
  const rect = element.getBoundingClientRect();
  const box = getBoxModel(window.getComputedStyle(element), rect);
  const rects = getBoxRects(rect, box);
  return (
    <>
      <Ring rect={rects.margin} edges={box.margin} color={MARGIN_COLOR} />
      <Ring rect={rects.border} edges={box.border} color={BORDER_COLOR} />
      <Ring rect={rects.padding} edges={box.padding} color={PADDING_COLOR} />
      <div className="absolute" style={{ ...place(rects.content), backgroundColor: CONTENT_COLOR }} />
      <SizeLabel rect={rect} />
    </>
  );
}

export interface OverlayProps {
  hovered: Element | null;
  selected: Element | null;
  measureTo: Element | null;
  /** Bumps when page edits change, so sibling gaps recompute. */
  editVersion?: number;
}

const rectOf = (el: Element) => {
  const r = el.getBoundingClientRect();
  return { top: r.top, left: r.left, width: r.width, height: r.height };
};

export function Overlay({ hovered, selected, measureTo, editVersion = 0 }: OverlayProps) {
  const tick = useViewportTick(hovered !== null || selected !== null);
  const target = selected ?? hovered;
  const measuring = selected !== null && selected.isConnected && measureTo !== null && measureTo.isConnected;
  const siblingSegments = useMemo(
    () => (selected && selected.isConnected ? siblingGaps(selected).map((g) => g.segment) : []),
    // tick and editVersion are deliberate recompute triggers
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selected, tick, editVersion],
  );
  const segments =
    selected !== null && measureTo !== null && measuring
      ? measureBetween(rectOf(selected), rectOf(measureTo))
      : siblingSegments;
  const outlined = measuring ? measureTo : hovered;
  const showOutline =
    selected !== null && outlined !== null && outlined !== selected && outlined.isConnected;
  return (
    <>
      {target && <BoxOverlay element={target} />}
      <Redlines segments={segments} />
      {showOutline && (
        <div className="absolute border border-dashed border-sky-400" style={place(outlined.getBoundingClientRect())} />
      )}
    </>
  );
}

import { useViewportTick } from './useViewportTick';

export const MAX_OUTLINES = 300;

export function HighlightOverlay({ elements }: { elements: readonly Element[] | null }) {
  useViewportTick(elements !== null);
  if (!elements || elements.length === 0) return null;
  const outlines = [];
  for (const el of elements) {
    if (outlines.length >= MAX_OUTLINES) break;
    if (!el.isConnected) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) continue;
    outlines.push(
      <div
        key={outlines.length}
        data-testid="scan-outline"
        className="absolute border-2 border-sky-400 bg-sky-400/10"
        style={{ top: r.top, left: r.left, width: r.width, height: r.height }}
      />,
    );
  }
  return <>{outlines}</>;
}

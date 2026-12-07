import type { RectLike } from './types';

export type Axis = 'x' | 'y';

/** A redline in viewport CSS px. x1 <= x2 and y1 <= y2. */
export interface Segment {
  axis: Axis;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  length: number;
}

const right = (r: RectLike) => r.left + r.width;
const bottom = (r: RectLike) => r.top + r.height;

export function hSeg(xa: number, xb: number, y: number): Segment {
  const x1 = Math.min(xa, xb);
  const x2 = Math.max(xa, xb);
  return { axis: 'x', x1, y1: y, x2, y2: y, length: x2 - x1 };
}

export function vSeg(ya: number, yb: number, x: number): Segment {
  const y1 = Math.min(ya, yb);
  const y2 = Math.max(ya, yb);
  return { axis: 'y', x1: x, y1, x2: x, y2, length: y2 - y1 };
}

/** Midpoint of the overlap of [a1, a2] and [b1, b2], or null when they do not overlap. */
export function overlapMid(a1: number, a2: number, b1: number, b2: number): number | null {
  const lo = Math.max(a1, b1);
  const hi = Math.min(a2, b2);
  return hi > lo ? (lo + hi) / 2 : null;
}

export function contains(outer: RectLike, inner: RectLike): boolean {
  return (
    outer.left <= inner.left &&
    outer.top <= inner.top &&
    right(inner) <= right(outer) &&
    bottom(inner) <= bottom(outer)
  );
}

const nonZero = (segments: Segment[]) => segments.filter((s) => s.length > 0);

export function measureBetween(a: RectLike, b: RectLike): Segment[] {
  if (contains(b, a) || contains(a, b)) {
    const [inner, outer] = contains(b, a) ? [a, b] : [b, a];
    const cx = inner.left + inner.width / 2;
    const cy = inner.top + inner.height / 2;
    return nonZero([
      vSeg(outer.top, inner.top, cx),
      vSeg(bottom(inner), bottom(outer), cx),
      hSeg(outer.left, inner.left, cy),
      hSeg(right(inner), right(outer), cy),
    ]);
  }

  const yMid = overlapMid(a.top, bottom(a), b.top, bottom(b)) ?? a.top + a.height / 2;
  const xMid = overlapMid(a.left, right(a), b.left, right(b)) ?? a.left + a.width / 2;
  const xSeparated = right(a) <= b.left || right(b) <= a.left;
  const ySeparated = bottom(a) <= b.top || bottom(b) <= a.top;
  const segments: Segment[] = [];

  if (xSeparated) {
    segments.push(right(a) <= b.left ? hSeg(right(a), b.left, yMid) : hSeg(right(b), a.left, yMid));
  }
  if (ySeparated) {
    segments.push(bottom(a) <= b.top ? vSeg(bottom(a), b.top, xMid) : vSeg(bottom(b), a.top, xMid));
  }
  if (!xSeparated && !ySeparated) {
    segments.push(
      hSeg(a.left, b.left, yMid),
      hSeg(right(a), right(b), yMid),
      vSeg(a.top, b.top, xMid),
      vSeg(bottom(a), bottom(b), xMid),
    );
  }
  return nonZero(segments);
}

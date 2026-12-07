import { elementLabel, type GetStyle } from './element-tree';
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

export type Side = 'top' | 'bottom' | 'right' | 'left';
export const SIDE_ORDER: readonly Side[] = ['top', 'bottom', 'right', 'left'];

export interface Candidate<T> {
  item: T;
  rect: RectLike;
}

export interface Nearest<T> {
  side: Side;
  item: T;
  rect: RectLike;
  gap: number;
  segment: Segment;
}

export function nearestOnEachSide<T>(rect: RectLike, candidates: Candidate<T>[]): Nearest<T>[] {
  const best = new Map<Side, Nearest<T>>();
  for (const { item, rect: c } of candidates) {
    const xMid = overlapMid(rect.left, right(rect), c.left, right(c));
    const yMid = overlapMid(rect.top, bottom(rect), c.top, bottom(c));
    let found: Nearest<T> | null = null;
    if (xMid !== null && bottom(c) <= rect.top) {
      found = { side: 'top', item, rect: c, gap: rect.top - bottom(c), segment: vSeg(bottom(c), rect.top, xMid) };
    } else if (xMid !== null && c.top >= bottom(rect)) {
      found = { side: 'bottom', item, rect: c, gap: c.top - bottom(rect), segment: vSeg(bottom(rect), c.top, xMid) };
    } else if (yMid !== null && c.left >= right(rect)) {
      found = { side: 'right', item, rect: c, gap: c.left - right(rect), segment: hSeg(right(rect), c.left, yMid) };
    } else if (yMid !== null && right(c) <= rect.left) {
      found = { side: 'left', item, rect: c, gap: rect.left - right(c), segment: hSeg(right(c), rect.left, yMid) };
    }
    if (!found) continue;
    const current = best.get(found.side);
    if (!current || found.gap < current.gap) best.set(found.side, found);
  }
  return SIDE_ORDER.flatMap((side) => best.get(side) ?? []);
}

export interface SiblingGap {
  side: Side;
  element: Element;
  label: string;
  gap: number;
  segment: Segment;
}

const NON_VISUAL = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT', 'LINK', 'META']);

const defaultGetStyle: GetStyle = (el) => (el.ownerDocument.defaultView ?? window).getComputedStyle(el);

const toRect = (r: DOMRect): RectLike => ({ top: r.top, left: r.left, width: r.width, height: r.height });

export function siblingGaps(el: Element, getStyle: GetStyle = defaultGetStyle): SiblingGap[] {
  const parent = el.parentElement;
  if (!parent) return [];
  const candidates: Candidate<Element>[] = [];
  for (const child of Array.from(parent.children)) {
    if (child === el || NON_VISUAL.has(child.tagName.toUpperCase())) continue;
    const style = getStyle(child);
    if (style.getPropertyValue('display') === 'none') continue;
    if (style.getPropertyValue('visibility') === 'hidden') continue;
    const rect = child.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    candidates.push({ item: child, rect: toRect(rect) });
  }
  return nearestOnEachSide(toRect(el.getBoundingClientRect()), candidates).map((n) => ({
    side: n.side,
    element: n.item,
    label: elementLabel(n.item),
    gap: n.gap,
    segment: n.segment,
  }));
}

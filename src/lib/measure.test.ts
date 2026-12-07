import { describe, expect, it } from 'vitest';
import { contains, measureBetween } from './measure';

const r = (left: number, top: number, width: number, height: number) => ({ left, top, width, height });
const lengths = (a: ReturnType<typeof r>, b: ReturnType<typeof r>) =>
  measureBetween(a, b).map((s) => [s.axis, s.length]);

describe('measureBetween', () => {
  it('side by side: one horizontal segment at the middle of the vertical overlap', () => {
    const segs = measureBetween(r(0, 0, 100, 50), r(140, 10, 60, 20));
    expect(segs).toEqual([{ axis: 'x', x1: 100, y1: 20, x2: 140, y2: 20, length: 40 }]);
  });

  it('same result when B is left of A', () => {
    expect(lengths(r(140, 10, 60, 20), r(0, 0, 100, 50))).toEqual([['x', 40]]);
  });

  it('stacked: one vertical segment at the middle of the horizontal overlap', () => {
    const segs = measureBetween(r(0, 0, 100, 50), r(20, 74, 40, 10));
    expect(segs).toEqual([{ axis: 'y', x1: 40, y1: 50, x2: 40, y2: 74, length: 24 }]);
  });

  it('diagonal: one segment on each axis', () => {
    expect(lengths(r(0, 0, 50, 50), r(90, 80, 10, 10))).toEqual([
      ['x', 40],
      ['y', 30],
    ]);
  });

  it('nested: four segments from inner edges to outer edges, either order', () => {
    const outer = r(0, 0, 200, 100);
    const inner = r(20, 10, 100, 50);
    const expected = [
      ['y', 10],
      ['y', 40],
      ['x', 20],
      ['x', 80],
    ];
    expect(lengths(inner, outer)).toEqual(expected);
    expect(lengths(outer, inner)).toEqual(expected);
  });

  it('nested: drops zero-length sides', () => {
    expect(lengths(r(0, 0, 100, 50), r(0, 0, 100, 60))).toEqual([['y', 10]]);
  });

  it('partial overlap: offsets between corresponding edges', () => {
    expect(lengths(r(0, 0, 100, 100), r(30, 50, 100, 100))).toEqual([
      ['x', 30],
      ['x', 30],
      ['y', 50],
      ['y', 50],
    ]);
  });

  it('touching elements give no segments', () => {
    expect(measureBetween(r(0, 0, 100, 50), r(100, 0, 50, 50))).toEqual([]);
  });
});

describe('contains', () => {
  it('is true for equal and inner rects, false otherwise', () => {
    expect(contains(r(0, 0, 10, 10), r(0, 0, 10, 10))).toBe(true);
    expect(contains(r(0, 0, 10, 10), r(2, 2, 5, 5))).toBe(true);
    expect(contains(r(2, 2, 5, 5), r(0, 0, 10, 10))).toBe(false);
  });
});

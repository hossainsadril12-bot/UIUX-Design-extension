import { describe, expect, it } from 'vitest';
import { contains, measureBetween, nearestOnEachSide, siblingGaps, SIDE_ORDER } from './measure';
import { fakeStyle } from './test-utils';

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

describe('nearestOnEachSide', () => {
  const me = r(100, 100, 100, 50);

  it('finds the nearest candidate on each side, in SIDE_ORDER', () => {
    const found = nearestOnEachSide(me, [
      { item: 'far-above', rect: r(100, 0, 100, 20) },
      { item: 'above', rect: r(120, 60, 50, 16) },
      { item: 'below', rect: r(100, 166, 100, 20) },
      { item: 'right', rect: r(208, 110, 40, 20) },
      { item: 'left', rect: r(40, 100, 50, 50) },
    ]);
    expect(found.map((f) => [f.side, f.item, f.gap])).toEqual([
      ['top', 'above', 24],
      ['bottom', 'below', 16],
      ['right', 'right', 8],
      ['left', 'left', 10],
    ]);
    expect(SIDE_ORDER).toEqual(['top', 'bottom', 'right', 'left']);
  });

  it('ignores candidates whose projection does not overlap (diagonal)', () => {
    expect(nearestOnEachSide(me, [{ item: 'diag', rect: r(300, 0, 20, 20) }])).toEqual([]);
  });

  it('gives a segment that spans the gap', () => {
    const [top] = nearestOnEachSide(me, [{ item: 'above', rect: r(100, 60, 100, 16) }]);
    expect(top?.segment).toEqual({ axis: 'y', x1: 150, y1: 76, x2: 150, y2: 100, length: 24 });
  });
});

describe('siblingGaps', () => {
  const rect = (el: Element, left: number, top: number, width: number, height: number) => {
    el.getBoundingClientRect = () =>
      ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }) as DOMRect;
  };

  it('measures visible element siblings and skips hidden, zero-size and non-visual ones', () => {
    document.body.innerHTML = `
      <div id="p">
        <h2 class="title" id="a"></h2>
        <button class="cta" id="me"></button>
        <p class="note" id="b"></p>
        <span id="hidden"></span>
        <span id="empty"></span>
        <script id="s"></script>
      </div>`;
    const $ = (id: string) => document.getElementById(id)!;
    rect($('a'), 0, 0, 200, 40);
    rect($('me'), 0, 64, 200, 40);
    rect($('b'), 0, 120, 200, 20);
    rect($('hidden'), 0, 106, 200, 10);
    rect($('empty'), 0, 105, 0, 0);
    rect($('s'), 0, 105, 200, 10);
    const getStyle = (el: Element) =>
      fakeStyle(el.id === 'hidden' ? { display: 'block', visibility: 'hidden' } : { display: 'block', visibility: 'visible' });

    const gaps = siblingGaps($('me'), getStyle);
    expect(gaps.map((g) => [g.side, g.label, g.gap])).toEqual([
      ['top', 'h2#a', 24],
      ['bottom', 'p#b', 16],
    ]);
  });

  it('returns [] for an element without a parent element', () => {
    expect(siblingGaps(document.documentElement)).toEqual([]);
  });
});

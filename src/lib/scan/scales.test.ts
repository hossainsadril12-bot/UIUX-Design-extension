import { describe, expect, it } from 'vitest';
import { buildScale } from './scales';
import type { ScanEntry } from './types';

const entry = (spacing: number[], radius: string[] = []): ScanEntry => ({
  element: document.createElement('div'),
  values: { colors: [], text: null, spacing, radius },
});

describe('buildScale', () => {
  it('counts spacing values per side and sorts ascending', () => {
    const a = entry([16, 16, 16, 16]);
    const b = entry([8, 24, 4]);
    const chips = buildScale([a, b], 'spacing');
    expect(chips.map((c) => [c.value, c.count])).toEqual([['4px', 1], ['8px', 1], ['16px', 4], ['24px', 1]]);
    expect(chips[2]!.elements).toEqual([a.element]);
  });
  it('puts percentage radii after px radii', () => {
    const chips = buildScale([entry([], ['50%', '8px', '4px', '8px']), entry([], ['12.5%'])], 'radius');
    expect(chips.map((c) => [c.value, c.count])).toEqual([['4px', 1], ['8px', 2], ['12.5%', 1], ['50%', 1]]);
  });
});

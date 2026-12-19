import { describe, expect, it } from 'vitest';
import { aggregateColors, buildPalette } from './palette';
import type { ColorRole, ScanEntry } from './types';

const c = (r: number, g: number, b: number, a = 1) => ({ r, g, b, a });
let n = 0;
const entry = (...colors: [ColorRole, ReturnType<typeof c>][]): ScanEntry => ({
  element: Object.assign(document.createElement('div'), { id: `e${n++}` }),
  values: { colors: colors.map(([role, color]) => ({ role, color })), text: null, spacing: [], radius: [] },
});

const BLUE = c(0x25, 0x63, 0xeb);
const BLUE_NEAR = c(0x25, 0x64, 0xea); // ΔE < 1
const ORANGE = c(0xf9, 0x73, 0x16);
const INK = c(0x11, 0x18, 0x27);
const WHITE = c(255, 255, 255);
const LINE = c(0xe5, 0xe7, 0xeb);
const SHADOW = c(0, 0, 0, 0.1);

const entries = [
  entry(['text', INK], ['background', WHITE]),
  entry(['text', INK], ['border', LINE], ['shadow', SHADOW]),
  entry(['background', BLUE], ['text', WHITE]),
  entry(['background', BLUE]),
  entry(['text', BLUE_NEAR]),
  entry(['background', ORANGE], ['shadow', c(0x25, 0x63, 0xeb, 0.5)]),
];

describe('aggregateColors', () => {
  it('counts each colour per role', () => {
    const usages = aggregateColors(entries);
    const ink = usages.find((u) => u.key === '#111827')!;
    expect(ink.counts).toEqual({ text: 2, background: 0, border: 0, shadow: 0 });
    expect(ink.elements.text).toHaveLength(2);
    const white = usages.find((u) => u.key === '#ffffff')!;
    expect(white.counts).toEqual({ text: 1, background: 1, border: 0, shadow: 0 });
  });
});

describe('buildPalette', () => {
  it('builds with 130,000 elements for one colourful colour in one role', () => {
    const big = Array.from({ length: 130000 }, () => ({}) as Element);
    const usage = {
      color: BLUE,
      key: '#2563eb',
      counts: { text: 0, background: 130000, border: 0, shadow: 0 },
      elements: { text: [], background: big, border: [], shadow: [] },
    };
    const p = buildPalette([usage], { mergeDeltaE: 0, varNames: new Map() });
    expect(p.accent[0]!.elements).toHaveLength(130000);
  });

  const usages = aggregateColors(entries);

  it('puts colourful colours in accent and neutrals in their roles, without neutral shadows', () => {
    const p = buildPalette(usages, { mergeDeltaE: 0, varNames: new Map() });
    expect(p.accent.map((r) => r.key)).toEqual(['#2563eb', '#2564ea', '#f97316', '#2563eb80']);
    expect(p.text.map((r) => [r.key, r.count])).toEqual([['#111827', 2], ['#ffffff', 1]]);
    expect(p.background.map((r) => r.key)).toEqual(['#ffffff']);
    expect(p.border.map((r) => r.key)).toEqual(['#e5e7eb']);
    expect([...p.text, ...p.background, ...p.border].some((r) => r.key === '#0000001a')).toBe(false);
  });

  it('merges near duplicates under the limit with the same alpha, lead = most used', () => {
    const p = buildPalette(usages, { mergeDeltaE: 2, varNames: new Map() });
    const blue = p.accent[0]!;
    expect(blue.key).toBe('#2563eb');
    expect(blue.count).toBe(3);
    expect(blue.variants.map((v) => v.key)).toEqual(['#2563eb', '#2564ea']);
    expect(blue.variants[0]!.deltaE).toBe(0);
    expect(blue.variants[1]!.deltaE).toBeLessThan(1);
    expect(blue.elements).toHaveLength(3);
    // the translucent blue shadow has a different alpha: own row
    expect(p.accent.map((r) => r.key)).toContain('#2563eb80');
  });

  it('records role counts on accent rows', () => {
    const p = buildPalette(usages, { mergeDeltaE: 0, varNames: new Map() });
    expect(p.accent[0]!.roleCounts).toEqual({ background: 2 });
  });

  it('attaches variable names by exact lead match', () => {
    const p = buildPalette(usages, { mergeDeltaE: 2, varNames: new Map([['#2563eb', '--brand'], ['#2564ea', '--near']]) });
    expect(p.accent[0]!.varName).toBe('--brand');
    expect(p.text[0]!.varName).toBeNull();
  });
});

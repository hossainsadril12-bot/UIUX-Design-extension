import { describe, expect, it } from 'vitest';
import { ACCENT_CHROMA, deltaE2000, deltaE2000Lab, isColorful, rgbToLab } from './delta-e';

const rgb = (r: number, g: number, b: number, a = 1) => ({ r, g, b, a });

describe('rgbToLab', () => {
  it('maps white and black to L 100 and 0', () => {
    const w = rgbToLab(rgb(255, 255, 255));
    expect(w.L).toBeCloseTo(100, 1);
    expect(w.a).toBeCloseTo(0, 1);
    expect(w.b).toBeCloseTo(0, 1);
    expect(rgbToLab(rgb(0, 0, 0)).L).toBeCloseTo(0, 3);
  });
  it('maps sRGB red to the known Lab value', () => {
    const red = rgbToLab(rgb(255, 0, 0));
    expect(red.L).toBeCloseTo(53.24, 1);
    expect(red.a).toBeCloseTo(80.09, 1);
    expect(red.b).toBeCloseTo(67.2, 1);
  });
});

describe('deltaE2000Lab (Sharma, Wu, Dalal 2005 test data)', () => {
  const cases: [number, number, number, number, number, number, number][] = [
    [50, 2.6772, -79.7751, 50, 0, -82.7485, 2.0425],
    [50, 3.1571, -77.2803, 50, 0, -82.7485, 2.8615],
    [50, 2.8361, -74.02, 50, 0, -82.7485, 3.4412],
    [50, 0, 0, 50, -1, 2, 2.3669],
    [50, 2.5, 0, 73, 25, -18, 27.1492],
    [50, 2.5, 0, 50, 0, -2.5, 4.3065],
    [60.2574, -34.0099, 36.2677, 60.4626, -34.1751, 39.4387, 1.2644],
  ];
  it.each(cases)('pair %#', (L1, a1, b1, L2, a2, b2, expected) => {
    expect(deltaE2000Lab({ L: L1, a: a1, b: b1 }, { L: L2, a: a2, b: b2 })).toBeCloseTo(expected, 4);
  });
  it('is 0 for the same colour and symmetric', () => {
    const p = { L: 40, a: 12, b: -30 };
    const q = { L: 45, a: 10, b: -20 };
    expect(deltaE2000Lab(p, p)).toBe(0);
    expect(deltaE2000Lab(p, q)).toBeCloseTo(deltaE2000Lab(q, p), 10);
  });
});

describe('deltaE2000', () => {
  it('is below 1 for #2563eb vs #2564ea and above 2 for blue vs orange', () => {
    expect(deltaE2000(rgb(0x25, 0x63, 0xeb), rgb(0x25, 0x64, 0xea))).toBeLessThan(1);
    expect(deltaE2000(rgb(0x25, 0x63, 0xeb), rgb(0xf9, 0x73, 0x16))).toBeGreaterThan(2);
  });
});

describe('isColorful', () => {
  it('uses OKLCH chroma 0.06', () => {
    expect(ACCENT_CHROMA).toBe(0.06);
    expect(isColorful(rgb(0x25, 0x63, 0xeb))).toBe(true); // blue-600
    expect(isColorful(rgb(0x6b, 0x72, 0x80))).toBe(false); // gray-500
    expect(isColorful(rgb(0x64, 0x74, 0x8b))).toBe(false); // slate-500, a bluish grey
    expect(isColorful(rgb(255, 255, 255))).toBe(false);
  });
});

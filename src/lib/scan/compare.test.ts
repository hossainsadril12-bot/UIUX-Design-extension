import { describe, expect, it } from 'vitest';
import { compareColors } from './compare';

const c = (r: number, g: number, b: number, a = 1) => ({ r, g, b, a });

describe('compareColors', () => {
  it('gives 5.17 for blue-600 on white: AA and AA large pass, AAA fails', () => {
    expect(compareColors(c(0x25, 0x63, 0xeb), c(255, 255, 255))).toEqual({ ratio: 5.17, aa: true, aaLarge: true, aaa: false });
  });
  it('gives 21 for black on white', () => {
    expect(compareColors(c(0, 0, 0), c(255, 255, 255))).toEqual({ ratio: 21, aa: true, aaLarge: true, aaa: true });
  });
  it('composites a translucent background over white and a translucent text over the background', () => {
    // 50% black over white = rgb(128,128,128); black text on it ~ 5.3
    const r = compareColors(c(0, 0, 0), c(0, 0, 0, 0.5));
    expect(r.ratio).toBeCloseTo(5.32, 1);
    // 50% white text over black = rgb(128,128,128) on black, the same ~ 5.32
    expect(compareColors(c(255, 255, 255, 0.5), c(0, 0, 0)).ratio).toBeCloseTo(5.32, 1);
  });
});

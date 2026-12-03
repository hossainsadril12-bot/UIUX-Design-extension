import { describe, expect, it } from 'vitest';
import { edgesShorthand, formatNumber, formatPx, pxToRem } from './units';

describe('units', () => {
  it('formats numbers', () => {
    expect(formatNumber(12.3456)).toBe('12.35');
    expect(formatNumber(4)).toBe('4');
    expect(formatNumber(-0)).toBe('0');
  });
  it('formats px', () => {
    expect(formatPx(12.3456)).toBe('12.35px');
    expect(formatPx(0)).toBe('0px');
  });
  it('converts px to rem', () => {
    expect(pxToRem(24, 16)).toBe('1.5rem');
    expect(pxToRem(10, 16)).toBe('0.625rem');
    expect(pxToRem(10, 0)).toBe('0rem');
  });
  it('builds CSS shorthand', () => {
    expect(edgesShorthand({ top: 0, right: 0, bottom: 0, left: 0 }, formatPx)).toBe('0px');
    expect(edgesShorthand({ top: 8, right: 16, bottom: 8, left: 16 }, formatPx)).toBe('8px 16px');
    expect(edgesShorthand({ top: 1, right: 2, bottom: 3, left: 2 }, formatPx)).toBe('1px 2px 3px');
    expect(edgesShorthand({ top: 1, right: 2, bottom: 3, left: 4 }, formatPx)).toBe('1px 2px 3px 4px');
    expect(
      edgesShorthand({ top: 8, right: 16, bottom: 8, left: 16 }, (n) => pxToRem(n, 16)),
    ).toBe('0.5rem 1rem');
  });
});

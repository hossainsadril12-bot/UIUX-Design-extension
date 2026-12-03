import { describe, expect, it } from 'vitest';
import {
  compositeOver,
  contrastRatio,
  evaluateContrast,
  isLargeText,
  resolveBackground,
} from './contrast';

const black = { r: 0, g: 0, b: 0, a: 1 };
const white = { r: 255, g: 255, b: 255, a: 1 };
const gray777 = { r: 119, g: 119, b: 119, a: 1 };
const gray767 = { r: 118, g: 118, b: 118, a: 1 };

describe('contrastRatio', () => {
  it('is 21 for black on white', () => {
    expect(contrastRatio(black, white)).toBeCloseTo(21, 5);
  });
  it('is symmetric', () => {
    expect(contrastRatio(white, gray777)).toBeCloseTo(contrastRatio(gray777, white), 10);
  });
});

describe('evaluateContrast', () => {
  it('fails AA for #777 on white at normal size', () => {
    const r = evaluateContrast(gray777, white, false, false);
    expect(r.ratio).toBe(4.48);
    expect(r.aa).toBe(false);
    expect(r.aaa).toBe(false);
  });
  it('passes AA for #777 on white as large text', () => {
    expect(evaluateContrast(gray777, white, true, false).aa).toBe(true);
  });
  it('passes AA for #767676 on white', () => {
    const r = evaluateContrast(gray767, white, false, true);
    expect(r.ratio).toBe(4.54);
    expect(r.aa).toBe(true);
    expect(r.approximate).toBe(true);
  });
  it('composites a translucent foreground first', () => {
    const r = evaluateContrast({ r: 0, g: 0, b: 0, a: 0 }, white, false, false);
    expect(r.ratio).toBe(1);
  });
});

describe('compositeOver', () => {
  it('mixes half red over blue', () => {
    expect(compositeOver({ r: 255, g: 0, b: 0, a: 0.5 }, { r: 0, g: 0, b: 255, a: 1 })).toEqual({
      r: 128,
      g: 0,
      b: 128,
      a: 1,
    });
  });
});

describe('resolveBackground', () => {
  it('defaults to white', () => {
    expect(resolveBackground([])).toEqual(white);
  });
  it('composites translucent layers over white', () => {
    expect(resolveBackground([{ r: 0, g: 0, b: 0, a: 0.5 }])).toEqual({ r: 128, g: 128, b: 128, a: 1 });
  });
  it('uses the outermost opaque layer under inner layers', () => {
    expect(resolveBackground([{ r: 255, g: 255, b: 255, a: 0.5 }, black])).toEqual({
      r: 128,
      g: 128,
      b: 128,
      a: 1,
    });
  });
});

describe('isLargeText', () => {
  it('follows WCAG thresholds', () => {
    expect(isLargeText(24, 400)).toBe(true);
    expect(isLargeText(18.66, 700)).toBe(true);
    expect(isLargeText(18.66, 400)).toBe(false);
    expect(isLargeText(16, 700)).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { extractColorTokens, formatAs, formatColor, hsvToRgb, parseCssColor, rgbToHsv } from './color';

describe('parseCssColor', () => {
  it('parses hex forms', () => {
    expect(parseCssColor('#f00')).toEqual({ r: 255, g: 0, b: 0, a: 1 });
    expect(parseCssColor('#3B82F6')).toEqual({ r: 59, g: 130, b: 246, a: 1 });
    expect(parseCssColor('#ff000080')?.a).toBeCloseTo(0.502, 3);
  });

  it('parses legacy and modern rgb', () => {
    expect(parseCssColor('rgb(255, 0, 0)')).toEqual({ r: 255, g: 0, b: 0, a: 1 });
    expect(parseCssColor('rgba(0, 0, 0, 0.5)')).toEqual({ r: 0, g: 0, b: 0, a: 0.5 });
    expect(parseCssColor('rgb(0 128 255 / 50%)')).toEqual({ r: 0, g: 128, b: 255, a: 0.5 });
  });

  it('parses hsl', () => {
    expect(parseCssColor('hsl(120 100% 50%)')).toEqual({ r: 0, g: 255, b: 0, a: 1 });
    expect(parseCssColor('hsla(240, 100%, 50%, 0.25)')).toEqual({ r: 0, g: 0, b: 255, a: 0.25 });
  });

  it('parses oklch close to sRGB red', () => {
    const c = parseCssColor('oklch(62.8% 0.2577 29.23)');
    expect(c).not.toBeNull();
    expect(Math.abs(c!.r - 255)).toBeLessThanOrEqual(1);
    expect(c!.g).toBeLessThanOrEqual(1);
    expect(c!.b).toBeLessThanOrEqual(1);
  });

  it('parses color(srgb) and transparent', () => {
    expect(parseCssColor('color(srgb 1 0 0)')).toEqual({ r: 255, g: 0, b: 0, a: 1 });
    expect(parseCssColor('transparent')).toEqual({ r: 0, g: 0, b: 0, a: 0 });
  });

  it('returns null for unsupported input', () => {
    expect(parseCssColor('red')).toBeNull();
    expect(parseCssColor('lab(50 20 30)')).toBeNull();
    expect(parseCssColor('')).toBeNull();
    expect(parseCssColor('rgb(a, b, c)')).toBeNull();
  });
});

describe('formatColor', () => {
  it('formats opaque red', () => {
    expect(formatColor({ r: 255, g: 0, b: 0, a: 1 })).toEqual({
      hex: '#ff0000',
      rgb: 'rgb(255 0 0)',
      hsl: 'hsl(0 100% 50%)',
      oklch: 'oklch(62.8% 0.258 29.2)',
    });
  });

  it('formats white with zero chroma and hue', () => {
    expect(formatColor({ r: 255, g: 255, b: 255, a: 1 }).oklch).toBe('oklch(100% 0 0)');
  });

  it('includes alpha', () => {
    const f = formatColor({ r: 0, g: 0, b: 0, a: 0.5 });
    expect(f.hex).toBe('#00000080');
    expect(f.rgb).toBe('rgb(0 0 0 / 0.5)');
    expect(f.hsl).toBe('hsl(0 0% 0% / 0.5)');
  });
});

describe('extractColorTokens', () => {
  it('finds colors in a box-shadow list', () => {
    expect(
      extractColorTokens('rgba(0, 0, 0, 0.1) 0px 1px 2px 0px, rgb(255, 0, 0) 0px 0px 0px 1px'),
    ).toEqual(['rgba(0, 0, 0, 0.1)', 'rgb(255, 0, 0)']);
  });

  it('finds colors in a gradient', () => {
    expect(
      extractColorTokens('linear-gradient(90deg, rgb(225, 29, 72) 0%, oklch(0.6 0.2 260) 100%)'),
    ).toEqual(['rgb(225, 29, 72)', 'oklch(0.6 0.2 260)']);
  });

  it('returns an empty list for none', () => {
    expect(extractColorTokens('none')).toEqual([]);
  });
});

describe('hsv', () => {
  it('round-trips primary and gray colors', () => {
    for (const c of [
      { r: 255, g: 0, b: 0, a: 1 },
      { r: 0, g: 128, b: 255, a: 0.5 },
      { r: 128, g: 128, b: 128, a: 1 },
      { r: 225, g: 29, b: 72, a: 1 },
    ]) {
      expect(hsvToRgb(rgbToHsv(c))).toEqual(c);
    }
  });
  it('reads hue, saturation and value', () => {
    expect(rgbToHsv({ r: 255, g: 0, b: 0, a: 1 })).toEqual({ h: 0, s: 1, v: 1, a: 1 });
    expect(rgbToHsv({ r: 0, g: 0, b: 0, a: 1 })).toEqual({ h: 0, s: 0, v: 0, a: 1 });
    expect(hsvToRgb({ h: 120, s: 1, v: 1, a: 1 })).toEqual({ r: 0, g: 255, b: 0, a: 1 });
  });
  it('formats in each format', () => {
    const c = { r: 225, g: 29, b: 72, a: 1 };
    expect(formatAs(c, 'hex')).toBe('#e11d48');
    expect(formatAs(c, 'rgb')).toBe('rgb(225 29 72)');
    expect(formatAs(c, 'hsl')).toMatch(/^hsl\(/);
    expect(formatAs(c, 'oklch')).toMatch(/^oklch\(/);
  });
});

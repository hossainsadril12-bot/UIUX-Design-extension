import { describe, expect, it } from 'vitest';
import {
  cleanFamilyName,
  colorValue,
  FONT_WEIGHTS,
  fontFamilyValue,
  genericOf,
  nudgeValue,
  parseFontSize,
  parseLetterSpacing,
  parseLineHeight,
} from './edit-values';

describe('parseFontSize', () => {
  it('reads px, rem and bare numbers', () => {
    expect(parseFontSize('18', 16)).toBe(18);
    expect(parseFontSize('18px', 16)).toBe(18);
    expect(parseFontSize('1.5rem', 16)).toBe(24);
    expect(parseFontSize('12.345', 16)).toBe(12.35);
  });
  it('clamps and rejects', () => {
    expect(parseFontSize('5000', 16)).toBe(1000);
    expect(parseFontSize('0.2', 16)).toBe(1);
    for (const bad of ['0', '-2', 'abc', '', '12em', '12;color:red']) expect(parseFontSize(bad, 16)).toBeNull();
  });
});

describe('parseLineHeight', () => {
  it('keeps normal and small bare numbers unitless', () => {
    expect(parseLineHeight('normal', 16)).toBe('normal');
    expect(parseLineHeight(' NORMAL ', 16)).toBe('normal');
    expect(parseLineHeight('1.5', 16)).toBe('1.5');
    expect(parseLineHeight('4.99', 16)).toBe('4.99');
  });
  it('treats 5 and above, px and rem as px', () => {
    expect(parseLineHeight('5', 16)).toBe('5px');
    expect(parseLineHeight('24', 16)).toBe('24px');
    expect(parseLineHeight('24px', 16)).toBe('24px');
    expect(parseLineHeight('1.5rem', 16)).toBe('24px');
  });
  it('rejects zero, negatives and junk', () => {
    for (const bad of ['0', '-1', '0px', 'abc', '', '1.5;x', '2em']) expect(parseLineHeight(bad, 16)).toBeNull();
  });
});

describe('parseLetterSpacing', () => {
  it('reads px, em and bare numbers', () => {
    expect(parseLetterSpacing('0.5')).toBe('0.5px');
    expect(parseLetterSpacing('-1px')).toBe('-1px');
    expect(parseLetterSpacing('0.05em')).toBe('0.05em');
    expect(parseLetterSpacing('1EM')).toBe('1em');
    expect(parseLetterSpacing('0.0125em')).toBe('0.013em');
  });
  it('clamps and rejects', () => {
    expect(parseLetterSpacing('999')).toBe('100px');
    expect(parseLetterSpacing('-9em')).toBe('-5em');
    for (const bad of ['', '1rem', 'x', '1px;', '--1']) expect(parseLetterSpacing(bad)).toBeNull();
  });
});

describe('family names', () => {
  it('cleans spacing and accepts safe names', () => {
    expect(cleanFamilyName('  Space   Grotesk ')).toBe('Space Grotesk');
    expect(cleanFamilyName('Font_Name-2.0')).toBe('Font_Name-2.0');
  });
  it('rejects quotes, semicolons, braces and empty or long names', () => {
    for (const bad of ['A"B', "A'B", 'a;b', 'a}b', 'a\\b', 'a,b', '', ' ', 'x'.repeat(65), '-x']) {
      expect(cleanFamilyName(bad)).toBeNull();
    }
  });
  it('builds a quoted value with a generic fallback', () => {
    expect(fontFamilyValue('Space Grotesk', 'serif')).toBe('"Space Grotesk", serif');
    expect(fontFamilyValue('Inter', 'Arial')).toBe('"Inter", sans-serif');
    expect(fontFamilyValue('x"y', 'serif')).toBeNull();
  });
  it('writes an unquoted generic even when the input is quoted', () => {
    expect(fontFamilyValue('Inter', '"serif')).toBe('"Inter", serif');
    expect(fontFamilyValue('Inter', "'serif'")).toBe('"Inter", serif');
  });
  it('finds the generic of a declared list', () => {
    expect(genericOf(['Inter', 'Georgia', 'serif'])).toBe('serif');
    expect(genericOf(['Inter', 'MONOSPACE'])).toBe('monospace');
    expect(genericOf([])).toBe('sans-serif');
  });
  it('returns an unquoted generic from a declared list', () => {
    expect(genericOf(['Inter', '"serif"'])).toBe('serif');
  });
});

describe('misc', () => {
  it('lists the nine weights', () => {
    expect(FONT_WEIGHTS).toEqual([100, 200, 300, 400, 500, 600, 700, 800, 900]);
  });
  it('formats colors as hex', () => {
    expect(colorValue({ r: 225, g: 29, b: 72, a: 1 })).toBe('#e11d48');
    expect(colorValue({ r: 0, g: 0, b: 0, a: 0.5 })).toBe('#00000080');
  });
  it('nudges by a step', () => {
    expect(nudgeValue(16, 1, false, 1)).toBe(17);
    expect(nudgeValue(16, -1, true, 1)).toBe(6);
    expect(nudgeValue(0.5, 1, false, 0.1)).toBe(0.6);
    expect(nudgeValue(0.5, -1, true, 0.1)).toBe(-0.5);
  });
});

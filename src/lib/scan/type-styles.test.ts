import { describe, expect, it } from 'vitest';
import { buildTypeStyles, cssFamily, typeStyleCss, typeStyleLabel, weightName } from './type-styles';
import type { ScanEntry, TextStyle } from './types';

const text = (tag: string, style: Partial<TextStyle> = {}): ScanEntry => ({
  element: document.createElement(tag),
  values: {
    colors: [],
    spacing: [],
    radius: [],
    text: { tag, family: 'Inter', size: 16, weight: 400, lineHeight: 24, letterSpacing: 'normal', ...style },
  },
});

describe('buildTypeStyles', () => {
  it('groups by text style, names by most used tag, sorts by size then weight then count', () => {
    const rows = buildTypeStyles([
      text('p'),
      text('p'),
      text('li'),
      text('h1', { size: 48, weight: 700, lineHeight: 56 }),
      text('span', { weight: 600 }),
    ]);
    expect(rows.map((r) => [r.tag, r.size, r.weight, r.count])).toEqual([
      ['h1', 48, 700, 1],
      ['span', 16, 600, 1],
      ['p', 16, 400, 3],
    ]);
    expect(rows[2]!.elements).toHaveLength(3);
  });
});

describe('labels and CSS', () => {
  const row: TextStyle = { family: 'Inter', size: 16, weight: 400, lineHeight: 24, letterSpacing: 0.5 };
  it('names weights', () => {
    expect(weightName(600)).toBe('Semibold');
    expect(weightName(450)).toBe('450');
  });
  it('builds the label', () => {
    expect(typeStyleLabel(row)).toBe('Inter 16/24 Regular +0.5px');
    expect(typeStyleLabel({ ...row, size: 16.5, lineHeight: 'normal', letterSpacing: 'normal' })).toBe('Inter 16.5/normal Regular');
  });
  it('builds the CSS block', () => {
    expect(typeStyleCss(row)).toBe(
      'font-family: "Inter", sans-serif;\nfont-size: 16px;\nfont-weight: 400;\nline-height: 24px;\nletter-spacing: 0.5px;',
    );
    expect(typeStyleCss({ ...row, family: 'system-ui', letterSpacing: 'normal' })).toBe(
      'font-family: system-ui;\nfont-size: 16px;\nfont-weight: 400;\nline-height: 24px;',
    );
  });
  it('escapes family names', () => {
    expect(cssFamily('A "B" \\C\nD')).toBe('"A \\"B\\" \\\\C D"');
  });
});

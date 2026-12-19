import { describe, expect, it } from 'vitest';
import { buildCssVariables, commentSafe, safeTag } from './css-export';
import type { Palette, PaletteRow } from './palette';
import type { TypeStyleRow } from './type-styles';

const row = (r: number, g: number, b: number, key: string): PaletteRow => ({
  lead: { r, g, b, a: 1 },
  key,
  count: 1,
  varName: null,
  variants: [],
  elements: [],
  roleCounts: {},
});
const palette: Palette = {
  accent: [row(0x25, 0x63, 0xeb, '#2563eb')],
  text: [row(0x11, 0x18, 0x27, '#111827')],
  background: [row(255, 255, 255, '#ffffff')],
  border: [row(0xe5, 0xe7, 0xeb, '#e5e7eb')],
};
const type = (tag: string, size: number, extra: Partial<TypeStyleRow> = {}): TypeStyleRow => ({
  tag, family: 'Inter', size, weight: 400, lineHeight: 24, letterSpacing: 'normal', count: 1, elements: [], ...extra,
});

describe('buildCssVariables', () => {
  it('writes the :root block in the agreed order', () => {
    const css = buildCssVariables({
      host: 'example.com',
      date: '2026-12-15',
      palette,
      typeStyles: [type('h1', 48, { weight: 700, lineHeight: 56 }), type('p', 16, { letterSpacing: 0.5 }), type('p', 14)],
      spacing: [{ value: '4px', count: 1, elements: [] }, { value: '8px', count: 1, elements: [] }],
      radius: [{ value: '8px', count: 1, elements: [] }, { value: '50%', count: 1, elements: [] }],
      format: 'hex',
    });
    expect(css).toBe(
      [
        ':root {',
        '  /* Pixel Lens page scan: example.com, 2026-12-15 */',
        '  --accent-1: #2563eb;',
        '  --text-1: #111827;',
        '  --bg-1: #ffffff;',
        '  --border-1: #e5e7eb;',
        '  --font-h1-family: "Inter", sans-serif;',
        '  --font-h1-size: 48px;',
        '  --font-h1-line-height: 56px;',
        '  --font-h1-weight: 700;',
        '  --font-p-family: "Inter", sans-serif;',
        '  --font-p-size: 16px;',
        '  --font-p-line-height: 24px;',
        '  --font-p-weight: 400;',
        '  --font-p-letter-spacing: 0.5px;',
        '  --font-p-2-family: "Inter", sans-serif;',
        '  --font-p-2-size: 14px;',
        '  --font-p-2-line-height: 24px;',
        '  --font-p-2-weight: 400;',
        '  --space-1: 4px;',
        '  --space-2: 8px;',
        '  --radius-1: 8px;',
        '  --radius-2: 50%;',
        '}',
      ].join('\n'),
    );
  });

  it('uses the chosen colour format', () => {
    const css = buildCssVariables({ host: 'a', date: 'd', palette, typeStyles: [], spacing: [], radius: [], format: 'rgb' });
    expect(css).toContain('--accent-1: rgb(37 99 235);');
  });

  it('cannot be broken out of by a host name or font family', () => {
    const css = buildCssVariables({
      host: 'evil*/ body{color:red} /*.com\n}',
      date: '2026-12-15',
      palette: { accent: [], text: [], background: [], border: [] },
      typeStyles: [type('p', 16, { family: 'X"; } body { color: red; } "\\' })],
      spacing: [],
      radius: [],
      format: 'hex',
    });
    const comment = css.split('\n')[1]!;
    expect(comment.indexOf('*/')).toBe(comment.length - 2);
    expect(css).toContain('--font-p-family: "X\\"; } body { color: red; } \\"\\\\", sans-serif;');
    expect(css.split('\n').filter((l) => l === '}')).toHaveLength(1);
  });
});

describe('helpers', () => {
  it('commentSafe removes nested */ and line breaks', () => {
    expect(commentSafe('a**//b\nc')).toBe('ab c');
  });
  it('safeTag keeps simple tags only', () => {
    expect(safeTag('H2')).toBe('h2');
    expect(safeTag('my-card')).toBe('my-card');
    expect(safeTag('x:y')).toBe('text');
  });
});

import { describe, expect, it, vi } from 'vitest';
import { toOklchString } from '../color';
import { el, makeNode } from './test-fixtures';
import { extractTokens, googleFontLink, sortLengths } from './tokens';
import type { CaptureNode } from './types';

const noLookups = { variableFor: () => null, fontSource: () => 'other' as const };

describe('extractTokens colours', () => {
  it('lists every colour once with HEX, OKLCH and variable, most used first', () => {
    const title = makeNode({ tag: 'h3', styles: { color: 'rgb(26, 26, 26)' } });
    const text = makeNode({ tag: 'p', styles: { color: 'rgb(26, 26, 26)' } });
    const card = makeNode({
      tag: 'div',
      styles: {
        'background-color': 'rgb(255, 255, 255)',
        'box-shadow': 'rgba(0, 0, 0, 0.1) 0px 1px 2px 0px',
        'border-top-color': 'rgba(0, 0, 0, 0)',
      },
      pseudo: [{ kind: 'before', content: '"★"', styles: { color: 'rgb(26, 26, 26)' } }],
      states: { hover: { color: '#1d4ed8 !important' } },
      children: [el(title), el(text)],
    });
    const variableFor = vi.fn((node: CaptureNode, property: string) => (node === title && property === 'color' ? '--ink' : null));
    const tokens = extractTokens([card], { variableFor, fontSource: () => 'other' });
    expect(tokens.colors.map((c) => [c.hex, c.uses, c.variable])).toEqual([
      ['#1a1a1a', 3, '--ink'],
      ['#ffffff', 1, null],
      ['#0000001a', 1, null],
      ['#1d4ed8', 1, null],
    ]);
    expect(tokens.colors[0]?.oklch).toBe(toOklchString({ r: 26, g: 26, b: 26, a: 1 }));
    // Once per colour seen in an element's own styles; never for a state-only colour.
    expect(variableFor).toHaveBeenCalledTimes(3);
  });
});

describe('extractTokens lengths', () => {
  it('lists spacing, radii and shadows as sorted distinct values', () => {
    const a = makeNode({
      tag: 'div',
      styles: {
        'padding-top': '16px',
        'padding-left': '4px',
        'margin-top': '0px',
        'row-gap': '8px',
        'margin-left': 'auto',
        'border-top-left-radius': '12px',
        'border-top-right-radius': '4px',
        'box-shadow': 'rgba(0, 0, 0, 0.1) 0px 1px 2px 0px',
        'text-shadow': 'none',
      },
    });
    const b = makeNode({ tag: 'div', styles: { 'padding-top': '16px', 'column-gap': '1.5rem', 'border-bottom-left-radius': '0px' } });
    const tokens = extractTokens([makeNode({ tag: 'section', children: [el(a), el(b)] })], noLookups);
    expect(tokens.spacing).toEqual(['1.5rem', '4px', '8px', '16px']);
    expect(tokens.radii).toEqual(['4px', '12px']);
    expect(tokens.shadows).toEqual(['rgba(0, 0, 0, 0.1) 0px 1px 2px 0px']);
  });

  it('sortLengths puts non-numbers last', () => {
    expect(sortLengths(['10px', 'calc(1px + 2%)', '2px', '10px'])).toEqual(['2px', '10px', 'calc(1px + 2%)']);
  });
});

describe('extractTokens fonts', () => {
  it('lists families with weights, source and a Google Fonts link, most used first', () => {
    const nodes = [
      makeNode({ tag: 'code', font: { family: 'Menlo', weight: '400' } }),
      makeNode({ tag: 'h1', font: { family: 'Inter', weight: '600' } }),
      makeNode({ tag: 'p', font: { family: 'Inter', weight: '400' } }),
      makeNode({ tag: 'p', font: { family: 'Inter', weight: '400' } }),
    ];
    const tokens = extractTokens([makeNode({ tag: 'div', children: nodes.map((n) => el(n)) })], {
      variableFor: () => null,
      fontSource: (family) => (family === 'Inter' ? 'google' : 'local'),
    });
    expect(tokens.fonts).toEqual([
      {
        family: 'Inter',
        weights: ['400', '600'],
        source: 'google',
        googleHref: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;600&display=swap',
        uses: 3,
      },
      { family: 'Menlo', weights: ['400'], source: 'local', googleHref: null, uses: 1 },
    ]);
  });

  it('googleFontLink keeps only weights the font has, and all of them if none match', () => {
    expect(googleFontLink('Inter', ['450', '700'])).toBe('https://fonts.googleapis.com/css2?family=Inter:wght@700&display=swap');
    expect(googleFontLink('Inter', ['450'])).toBe(
      'https://fonts.googleapis.com/css2?family=Inter:wght@100;200;300;400;500;600;700;800;900&display=swap',
    );
    expect(googleFontLink('Not A Font', ['400'])).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { collectElement, roundHalf } from './collect';
import type { StyleLike } from './types';

const style = (props: Record<string, string>): StyleLike => ({ getPropertyValue: (p) => props[p] ?? '' });
const box = { width: 100, height: 20 };
const family = (stack: string) => stack.split(',')[0]!.replace(/"/g, '').trim();
const el = (html: string): Element => {
  const host = document.createElement('div');
  host.innerHTML = html;
  return host.firstElementChild!;
};
const base = { color: 'rgb(17, 24, 39)', 'background-color': 'rgba(0, 0, 0, 0)', opacity: '1', visibility: 'visible', display: 'block' };

describe('collectElement', () => {
  it('returns null for hidden, transparent and zero-size elements', () => {
    const p = el('<p>Hi</p>');
    expect(collectElement(p, style({ ...base, visibility: 'hidden' }), box, family)).toBeNull();
    expect(collectElement(p, style({ ...base, opacity: '0' }), box, family)).toBeNull();
    expect(collectElement(p, style(base), { width: 0, height: 0 }, family)).toBeNull();
  });

  it('reads text colour only for elements with direct text or form controls', () => {
    const withText = collectElement(el('<p>Hi</p>'), style(base), box, family)!;
    expect(withText.colors).toContainEqual({ role: 'text', color: { r: 17, g: 24, b: 39, a: 1 } });
    const wrapper = collectElement(el('<div><p>Hi</p></div>'), style(base), box, family)!;
    expect(wrapper.colors.filter((c) => c.role === 'text')).toEqual([]);
    const button = collectElement(el('<button></button>'), style(base), box, family)!;
    expect(button.colors.some((c) => c.role === 'text')).toBe(true);
  });

  it('reads background colour and gradient stops, skipping transparent', () => {
    const v = collectElement(
      el('<div></div>'),
      style({ ...base, 'background-color': 'rgb(255, 255, 255)', 'background-image': 'linear-gradient(rgb(37, 99, 235), rgba(0, 0, 0, 0))' }),
      box,
      family,
    )!;
    expect(v.colors.filter((c) => c.role === 'background').map((c) => c.color)).toEqual([
      { r: 255, g: 255, b: 255, a: 1 },
      { r: 37, g: 99, b: 235, a: 1 },
    ]);
  });

  it('reads border colours only for drawn sides and dedupes them', () => {
    const sides = (w: string, s: string) => ({
      'border-top-width': w, 'border-top-style': s, 'border-top-color': 'rgb(229, 231, 235)',
      'border-right-width': w, 'border-right-style': s, 'border-right-color': 'rgb(229, 231, 235)',
      'border-bottom-width': '0px', 'border-bottom-style': s, 'border-bottom-color': 'rgb(255, 0, 0)',
      'border-left-width': w, 'border-left-style': 'none', 'border-left-color': 'rgb(0, 255, 0)',
    });
    const v = collectElement(el('<div></div>'), style({ ...base, ...sides('1px', 'solid') }), box, family)!;
    expect(v.colors.filter((c) => c.role === 'border')).toEqual([
      { role: 'border', color: { r: 229, g: 231, b: 235, a: 1 } },
    ]);
  });

  it('reads SVG fill and stroke', () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    const v = collectElement(svg, style({ ...base, fill: 'rgb(37, 99, 235)', stroke: 'rgb(0, 0, 0)', 'stroke-width': '2px' }), box, family)!;
    expect(v.colors).toContainEqual({ role: 'background', color: { r: 37, g: 99, b: 235, a: 1 } });
    expect(v.colors).toContainEqual({ role: 'border', color: { r: 0, g: 0, b: 0, a: 1 } });
  });

  it('reads shadow colours as role shadow', () => {
    const v = collectElement(el('<div></div>'), style({ ...base, 'box-shadow': 'rgba(37, 99, 235, 0.5) 0px 4px 8px 0px' }), box, family)!;
    expect(v.colors).toContainEqual({ role: 'shadow', color: { r: 37, g: 99, b: 235, a: 0.5 } });
  });

  it('reads the text style for elements with direct text', () => {
    const v = collectElement(
      el('<h1>Title</h1>'),
      style({ ...base, 'font-family': '"Inter", sans-serif', 'font-size': '48px', 'font-weight': '700', 'line-height': '56px', 'letter-spacing': 'normal' }),
      box,
      family,
    )!;
    expect(v.text).toEqual({ tag: 'h1', family: 'Inter', size: 48, weight: 700, lineHeight: 56, letterSpacing: 'normal' });
    expect(collectElement(el('<div><b>x</b></div>'), style(base), box, family)!.text).toBeNull();
  });

  it.each([
    ['-0.2px', -0.2],
    ['-0.32px', -0.32],
    ['0.2px', 0.2],
    ['-0.0224px', -0.022],
    ['1px', 1],
  ])('keeps a letter-spacing of %s to 0.001px instead of the nearest 0.5px', (value, expected) => {
    const v = collectElement(el('<p>Hi</p>'), style({ ...base, 'letter-spacing': value }), box, family)!;
    expect(v.text!.letterSpacing).toBe(expected);
  });

  it('rounds font size and line-height to the nearest 0.5px', () => {
    const v = collectElement(el('<p>Hi</p>'), style({ ...base, 'font-size': '16.3px', 'line-height': '24.2px' }), box, family)!;
    expect(v.text).toMatchObject({ size: 16.5, lineHeight: 24 });
  });

  it('never reports a letter-spacing of negative zero', () => {
    const v = collectElement(el('<p>Hi</p>'), style({ ...base, 'letter-spacing': '-0.0001px' }), box, family)!;
    expect(v.text!.letterSpacing).toBe(0);
  });

  it('reads spacing, gaps only on flex/grid, and drops auto-centring margins', () => {
    const v = collectElement(
      el('<div></div>'),
      style({ ...base, display: 'block', 'padding-top': '16px', 'padding-right': '0px', 'padding-bottom': '16.3px', 'padding-left': '8px',
        'margin-top': '-4px', 'margin-right': '312px', 'margin-bottom': '24px', 'margin-left': '312px', 'row-gap': '12px', 'column-gap': '12px' }),
      box,
      family,
    )!;
    expect(v.spacing).toEqual([16, 16.5, 8, 24]);
    const flex = collectElement(el('<div></div>'), style({ ...base, display: 'flex', 'row-gap': '12px', 'column-gap': '0px' }), box, family)!;
    expect(flex.spacing).toEqual([12]);
  });

  it('keeps asymmetric margins and margins on inline elements', () => {
    const v = collectElement(el('<span>x</span>'), style({ ...base, display: 'inline', 'margin-left': '8px', 'margin-right': '8px' }), box, family)!;
    expect(v.spacing).toEqual([8, 8]);
  });

  it('reads radius corners as px or %', () => {
    const v = collectElement(
      el('<div></div>'),
      style({ ...base, 'border-top-left-radius': '8px', 'border-top-right-radius': '8px 4px', 'border-bottom-right-radius': '50%', 'border-bottom-left-radius': '0px' }),
      box,
      family,
    )!;
    expect(v.radius).toEqual(['8px', '8px', '50%']);
  });
});

describe('roundHalf', () => {
  it('rounds to the nearest 0.5', () => {
    expect(roundHalf(16.3)).toBe(16.5);
    expect(roundHalf(16.2)).toBe(16);
    expect(roundHalf(-0.3)).toBe(-0.5);
  });
});

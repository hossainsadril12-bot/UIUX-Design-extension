import { describe, expect, it } from 'vitest';
import { cssSelectorFor, elementCss } from './element-css';
import { fakeStyle } from './test-utils';

const base: Record<string, string> = {
  color: 'rgb(255, 255, 255)',
  'font-family': 'Inter, sans-serif',
  'font-size': '16px',
  'font-weight': '500',
  'line-height': 'normal',
  'letter-spacing': 'normal',
  'text-transform': 'none',
  'text-align': 'start',
  'text-decoration-line': 'none',
  'font-style': 'normal',
  'background-color': 'rgba(0, 0, 0, 0)',
  'background-image': 'none',
  display: 'block',
  opacity: '1',
  'box-shadow': 'none',
};
for (const s of ['top', 'right', 'bottom', 'left']) {
  base[`padding-${s}`] = '0px';
  base[`margin-${s}`] = '0px';
  base[`border-${s}-width`] = '0px';
  base[`border-${s}-style`] = 'none';
  base[`border-${s}-color`] = 'rgb(0, 0, 0)';
}
for (const c of ['top-left', 'top-right', 'bottom-right', 'bottom-left']) base[`border-${c}-radius`] = '0px';

const css = (over: Record<string, string>, format: 'hex' | 'rgb' = 'hex') =>
  elementCss(fakeStyle({ ...base, ...over }), '.btn', format);

describe('elementCss', () => {
  it('always writes the text styles and skips initial values', () => {
    expect(css({})).toBe(
      ['.btn {', '  color: #ffffff;', '  font-family: Inter, sans-serif;', '  font-size: 16px;', '  font-weight: 500;', '}'].join('\n'),
    );
  });

  it('writes colours in the chosen format, inside gradients and shadows too', () => {
    const out = css(
      {
        'background-color': 'rgb(79, 70, 229)',
        'background-image': 'linear-gradient(135deg, rgb(79, 70, 229) 0%, rgb(147, 51, 234) 100%)',
        'box-shadow': 'rgba(0, 0, 0, 0.08) 0px 1px 3px 0px',
      },
      'hex',
    );
    expect(out).toContain('  background-color: #4f46e5;');
    expect(out).toContain('  background-image: linear-gradient(135deg, #4f46e5 0%, #9333ea 100%);');
    expect(out).toContain('  box-shadow: #00000014 0px 1px 3px 0px;');
    expect(css({ 'background-color': 'rgb(79, 70, 229)' }, 'rgb')).toContain('background-color: rgb(79 70 229);');
  });

  it('collapses padding, margin and radius, and skips them when all zero', () => {
    const out = css({
      'padding-top': '12px',
      'padding-right': '20px',
      'padding-bottom': '12px',
      'padding-left': '20px',
      'border-top-left-radius': '12px',
      'border-top-right-radius': '12px',
      'border-bottom-right-radius': '12px',
      'border-bottom-left-radius': '12px',
    });
    expect(out).toContain('  padding: 12px 20px;');
    expect(out).toContain('  border-radius: 12px;');
    expect(out).not.toContain('margin');
  });

  it('writes elliptical corners as "horizontal / vertical"', () => {
    const out = css({
      'border-top-left-radius': '50% 20%',
      'border-top-right-radius': '50% 20%',
      'border-bottom-right-radius': '50% 20%',
      'border-bottom-left-radius': '50% 20%',
    });
    expect(out).toContain('  border-radius: 50% / 20%;');
  });

  it('writes one border line when all sides match, else one line per side', () => {
    const sides = (w: string) => ({
      'border-top-width': w,
      'border-right-width': w,
      'border-bottom-width': w,
      'border-left-width': w,
      'border-top-style': 'solid',
      'border-right-style': 'solid',
      'border-bottom-style': 'solid',
      'border-left-style': 'solid',
      'border-top-color': 'rgb(229, 231, 235)',
      'border-right-color': 'rgb(229, 231, 235)',
      'border-bottom-color': 'rgb(229, 231, 235)',
      'border-left-color': 'rgb(229, 231, 235)',
    });
    expect(css(sides('1px'))).toContain('  border: 1px solid #e5e7eb;');
    const one = css({ ...sides('0px'), 'border-bottom-width': '2px' });
    expect(one).toContain('  border-bottom: 2px solid #e5e7eb;');
    expect(one).not.toContain('border-top');
  });

  it('writes flex layout values that differ from the defaults', () => {
    const out = css({
      display: 'flex',
      'flex-direction': 'column',
      'flex-wrap': 'nowrap',
      'justify-content': 'center',
      'align-items': 'normal',
      'row-gap': '12px',
      'column-gap': '12px',
    });
    expect(out).toContain('  display: flex;');
    expect(out).toContain('  flex-direction: column;');
    expect(out).toContain('  justify-content: center;');
    expect(out).toContain('  gap: 12px;');
    expect(out).not.toContain('flex-wrap');
    expect(out).not.toContain('align-items');
  });

  it('keeps other text styles only when set', () => {
    const out = css({
      'line-height': '24px',
      'letter-spacing': '1.2px',
      'text-transform': 'uppercase',
      'text-align': 'center',
      'text-decoration-line': 'underline',
      'font-style': 'italic',
      opacity: '0.5',
    });
    for (const line of [
      'line-height: 24px;',
      'letter-spacing: 1.2px;',
      'text-transform: uppercase;',
      'text-align: center;',
      'text-decoration: underline;',
      'font-style: italic;',
      'opacity: 0.5;',
    ]) {
      expect(out).toContain(`  ${line}`);
    }
  });
});

describe('cssSelectorFor', () => {
  it('uses the first class, else the tag', () => {
    const a = document.createElement('button');
    a.className = 'btn btn-primary';
    expect(cssSelectorFor(a)).toBe('.btn');
    expect(cssSelectorFor(document.createElement('h1'))).toBe('h1');
  });
});

import { describe, expect, it } from 'vitest';
import { sampleCapture } from '../capture/test-fixtures';
import type { StyleClass } from '../capture/types';
import { classRules, cssRule, renderCss, stateRules } from './css';

describe('CSS rules', () => {
  it('cssRule writes one declaration per line', () => {
    expect(cssRule('.c1', { color: 'red', 'padding-top': '4px' })).toBe('.c1 {\n  color: red;\n  padding-top: 4px;\n}');
  });

  it('renderCss writes class rules, pseudo-element rules with content first, then state rules', () => {
    const css = renderCss(sampleCapture().classes);
    expect(css).toContain('.c5 {\n  padding-top: 4px;\n}');
    expect(css).toContain('.c9::before {\n  content: "→";\n  margin-right: 4px;\n}');
    expect(css).toContain('.c9:hover {\n  color: rgb(30, 64, 175);\n}');
    expect(css).toContain('.c9:focus-visible {\n  outline-color: rgb(29, 78, 216);\n}');
    expect(css.indexOf('.c9:hover')).toBeGreaterThan(css.indexOf('.c8 {'));
    expect(css.split('\n\n')).toHaveLength(12);
  });

  it('skips the base rule of a class that only has a pseudo-element', () => {
    const only: StyleClass = {
      name: 'c1',
      styles: {},
      pseudo: [{ kind: 'after', content: '""', styles: { display: 'block' } }],
      states: {},
      part: 0,
      uses: 1,
    };
    expect(classRules(only)).toEqual(['.c1::after {\n  content: "";\n  display: block;\n}']);
    expect(stateRules(only)).toEqual([]);
  });
});

import { afterEach, describe, expect, it } from 'vitest';
import { collectStyleRules } from '../css-rules';
import { fakeStyle } from '../test-utils';
import { collectStateRules, resolveVars, splitSelectorList, statesFor, statesIn, stripStates } from './states';
import type { StateRule } from './types';

afterEach(() => {
  document.head.innerHTML = '';
  document.body.innerHTML = '';
});

describe('selector helpers', () => {
  it('splits selector lists only at top-level commas', () => {
    expect(splitSelectorList('.a:hover, :is(.b, .c):focus , [data-x="1,2"]')).toEqual([
      '.a:hover',
      ':is(.b, .c):focus',
      '[data-x="1,2"]',
    ]);
  });

  it('finds the states a selector uses, in a fixed order', () => {
    expect(statesIn('.btn:active:hover')).toEqual(['hover', 'active']);
    expect(statesIn('.a:focus-visible')).toEqual(['focus-visible']);
    expect(statesIn('.a:focus-within')).toEqual([]);
    expect(statesIn('.a')).toEqual([]);
  });

  it('removes states and keeps the selector matchable', () => {
    expect(stripStates('.btn:hover')).toBe('.btn');
    expect(stripStates('.card:hover .title')).toBe('.card .title');
    expect(stripStates(':hover')).toBe('*');
    expect(stripStates('a :focus-visible')).toBe('a *');
    expect(stripStates('.a:focus-within')).toBe('.a:focus-within');
    expect(stripStates('.btn:focus-visible:active')).toBe('.btn');
  });
});

describe('collectStateRules', () => {
  it('records one rule per state selector, with its declarations', () => {
    document.head.innerHTML = `<style>
      .btn:hover, .x { cursor: pointer; }
      .card:hover .title { opacity: 0.8; }
      .btn:active:hover { cursor: grab; }
      .plain { cursor: text; }
    </style>`;
    expect(collectStateRules(collectStyleRules(document))).toEqual([
      { state: 'hover', base: '.btn', declarations: { cursor: 'pointer' } },
      { state: 'hover', base: '.card .title', declarations: { opacity: '0.8' } },
      { state: 'hover', base: '.btn', declarations: { cursor: 'grab' } },
      { state: 'active', base: '.btn', declarations: { cursor: 'grab' } },
    ]);
  });
});

describe('resolveVars', () => {
  const style = fakeStyle({ '--brand': '#1d4ed8', '--ring': 'var(--brand)' });

  it('replaces variables with their computed value, then the fallback', () => {
    expect(resolveVars('var(--brand)', style)).toBe('#1d4ed8');
    expect(resolveVars('0 0 0 2px var(--ring)', style)).toBe('0 0 0 2px #1d4ed8');
    expect(resolveVars('var(--missing, rgb(1, 2, 3))', style)).toBe('rgb(1, 2, 3)');
    expect(resolveVars('var(--missing)', style)).toBe('var(--missing)');
    expect(resolveVars('red', style)).toBe('red');
  });
});

describe('statesFor', () => {
  it('collects declarations of every matching state rule, later rules winning', () => {
    document.body.innerHTML = '<div class="card"><a class="btn title">Go</a></div>';
    const a = document.querySelector('a')!;
    const rules: StateRule[] = [
      { state: 'focus', base: '.btn', declarations: { color: 'var(--brand)' } },
      { state: 'hover', base: '.btn', declarations: { color: 'red', cursor: 'pointer' } },
      { state: 'hover', base: '.card .btn', declarations: { color: 'blue' } },
      { state: 'active', base: '.nope', declarations: { color: 'green' } },
      { state: 'hover', base: '::-bad(', declarations: { color: 'black' } },
    ];
    const resolve = (v: string) => resolveVars(v, fakeStyle({ '--brand': '#123456' }));
    const states = statesFor(a, rules, resolve);
    expect(states).toEqual({ hover: { color: 'blue', cursor: 'pointer' }, focus: { color: '#123456' } });
    expect(Object.keys(states)).toEqual(['hover', 'focus']);
  });
});

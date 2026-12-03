import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { collectStyleRules } from './css-rules';
import { candidateProperties, extractVarName, findColorVariable } from './css-vars';

let styleEl: HTMLStyleElement;

beforeEach(() => {
  styleEl = document.createElement('style');
  styleEl.textContent = `
    :root { --brand: #3b82f6; }
    .btn { background-color: var(--brand); color: white; }
    .btn.alt { background-color: #000000; }
    .card { border-top-color: var(--line, #cccccc); }
    .text-scope { color: var(--ink); }
    @media (min-width: 1px) { .m { color: var(--media); } }
    @media (max-width: 1px) { .m { color: var(--never); } }
  `;
  document.head.appendChild(styleEl);
  document.body.innerHTML = `
    <button id="b1" class="btn">One</button>
    <button id="b2" class="btn alt">Two</button>
    <div id="card" class="card">Card</div>
    <div class="text-scope"><span id="child">Child</span></div>
    <p id="m" class="m">Media</p>
    <p id="inline" style="color: var(--inline)">Inline</p>`;
});

afterEach(() => {
  styleEl.remove();
});

const byId = (id: string) => document.getElementById(id)!;

describe('extractVarName', () => {
  it('reads the first variable name', () => {
    expect(extractVarName('var(--brand, #fff)')).toBe('--brand');
    expect(extractVarName('1px solid var( --line )')).toBe('--line');
    expect(extractVarName('rgb(0, 0, 0)')).toBeNull();
  });
});

describe('candidateProperties', () => {
  it('includes shorthands', () => {
    expect(candidateProperties('background-color')).toEqual(['background-color', 'background']);
    expect(candidateProperties('border-left-color')).toEqual([
      'border-left-color',
      'border-color',
      'border-left',
      'border',
    ]);
    expect(candidateProperties('color')).toEqual(['color']);
  });
});

describe('findColorVariable', () => {
  it('finds a variable on a matching rule', () => {
    const rules = collectStyleRules(document);
    expect(findColorVariable(byId('b1'), 'background-color', rules)).toBe('--brand');
  });
  it('lets a later literal value override an earlier variable', () => {
    const rules = collectStyleRules(document);
    expect(findColorVariable(byId('b2'), 'background-color', rules)).toBeNull();
  });
  it('finds border variables', () => {
    const rules = collectStyleRules(document);
    expect(findColorVariable(byId('card'), 'border-top-color', rules)).toBe('--line');
  });
  it('inherits color variables from ancestors', () => {
    const rules = collectStyleRules(document);
    expect(findColorVariable(byId('child'), 'color', rules)).toBe('--ink');
  });
  it('respects media queries', () => {
    const rules = collectStyleRules(document);
    expect(findColorVariable(byId('m'), 'color', rules)).toBe('--media');
  });
  it('reads inline styles first', () => {
    const rules = collectStyleRules(document);
    expect(findColorVariable(byId('inline'), 'color', rules)).toBe('--inline');
  });
  it('does not inherit non-inherited properties', () => {
    const rules = collectStyleRules(document);
    expect(findColorVariable(byId('child'), 'background-color', rules)).toBeNull();
  });
});

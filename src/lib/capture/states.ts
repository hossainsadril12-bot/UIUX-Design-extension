import type { StyleLike } from '../types';
import { STATE_NAMES, type Declarations, type StateName, type StateRule } from './types';

const STATE_PSEUDO = ':(?:hover|focus-visible|focus|active)(?![\\w-])';
const STATE_RE = new RegExp(STATE_PSEUDO, 'g');
/** A state pseudo-class that starts a compound (".a :hover", ":hover") needs a "*" once it is removed. */
const BARE_STATE_RE = new RegExp(`(^|[\\s>+~(])(?=${STATE_PSEUDO})`, 'g');
const VAR_RE = /var\(\s*(--[\w-]+)\s*(?:,\s*((?:[^()]|\([^()]*\))*))?\)/g;

/** Splits "a, b" at top-level commas (not inside parentheses, brackets or quotes). */
export function splitSelectorList(selector: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let current = '';
  for (const ch of selector) {
    if (quote) {
      current += ch;
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(' || ch === '[') depth += 1;
    else if (ch === ')' || ch === ']') depth -= 1;
    else if (ch === ',' && depth === 0) {
      out.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  out.push(current.trim());
  return out.filter((s) => s !== '');
}

export function statesIn(selector: string): StateName[] {
  const found = new Set(Array.from(selector.matchAll(STATE_RE), (m) => m[0].slice(1)));
  return STATE_NAMES.filter((s) => found.has(s));
}

export function stripStates(selector: string): string {
  return selector.replace(BARE_STATE_RE, '$1*').replace(STATE_RE, '').trim();
}

export function ruleDeclarations(style: CSSStyleDeclaration): Declarations {
  const out: Declarations = {};
  for (let i = 0; i < style.length; i += 1) {
    const property = style.item(i);
    const value = style.getPropertyValue(property).trim();
    if (property === '' || value === '') continue;
    out[property] = style.getPropertyPriority(property) === 'important' ? `${value} !important` : value;
  }
  return out;
}

/** Every selector of every readable rule that uses :hover, :focus, :focus-visible or :active. */
export function collectStateRules(rules: readonly CSSStyleRule[]): StateRule[] {
  const out: StateRule[] = [];
  for (const rule of rules) {
    const declarations = ruleDeclarations(rule.style);
    if (Object.keys(declarations).length === 0) continue;
    for (const selector of splitSelectorList(rule.selectorText)) {
      const states = statesIn(selector);
      if (states.length === 0) continue;
      const base = stripStates(selector);
      for (const state of states) out.push({ state, base, declarations });
    }
  }
  return out;
}

/** Replaces var(--x[, fallback]) with the element's computed custom property (up to 5 levels deep). */
export function resolveVars(value: string, style: StyleLike): string {
  let out = value;
  for (let i = 0; i < 5 && out.includes('var('); i += 1) {
    const next = out.replace(VAR_RE, (whole: string, name: string, fallback: string | undefined) => {
      const resolved = style.getPropertyValue(name).trim();
      if (resolved !== '') return resolved;
      return fallback !== undefined ? fallback.trim() : whole;
    });
    if (next === out) break;
    out = next;
  }
  return out;
}

const safeMatches = (el: Element, selector: string): boolean => {
  try {
    return el.matches(selector);
  } catch {
    return false;
  }
};

/** A rule applies when its selector, with the state pseudo-classes removed, matches the element. */
export function statesFor(
  el: Element,
  rules: readonly StateRule[],
  resolve: (value: string) => string,
): Partial<Record<StateName, Declarations>> {
  const found: Partial<Record<StateName, Declarations>> = {};
  for (const rule of rules) {
    if (!safeMatches(el, rule.base)) continue;
    const target = (found[rule.state] ??= {});
    for (const [property, value] of Object.entries(rule.declarations)) target[property] = resolve(value);
  }
  const out: Partial<Record<StateName, Declarations>> = {};
  for (const state of STATE_NAMES) {
    const declarations = found[state];
    if (declarations) out[state] = declarations;
  }
  return out;
}

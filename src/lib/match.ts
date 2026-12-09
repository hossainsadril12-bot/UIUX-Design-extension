// src/lib/match.ts
import { hasDirectText } from './element-tree';
import type { StyleLike } from './types';

export type MatchKind = 'text' | 'box';

// Their "text" is code, not visible text.
const NON_TEXT = new Set(['script', 'style', 'template', 'noscript']);

export interface MatchOptions {
  exclude: Element | null;
  getStyle: (el: Element) => StyleLike;
  limit?: number;
}

export function textStyleKey(style: StyleLike): string {
  const get = (p: string) => style.getPropertyValue(p).trim();
  const family = get('font-family').toLowerCase().replace(/\s*,\s*/g, ',').replace(/\s+/g, ' ');
  return [family, get('font-size'), get('font-weight'), get('line-height'), get('letter-spacing')].join('|');
}

export function classKey(el: Element): string {
  return [el.localName, ...Array.from(el.classList).sort()].join('.');
}

export function findSameStyle(el: Element, kind: MatchKind, options: MatchOptions): Element[] {
  const { exclude, getStyle, limit = 2000 } = options;
  const body = el.ownerDocument.body;
  if (!body) return [el];
  const excluded = (c: Element) => exclude !== null && (c === exclude || exclude.contains(c));
  const out: Element[] = [el];

  if (kind === 'box') {
    const key = classKey(el);
    for (const c of Array.from(body.getElementsByTagName(el.localName))) {
      if (out.length >= limit) break;
      if (c !== el && !excluded(c) && classKey(c) === key) out.push(c);
    }
    return out;
  }

  const key = textStyleKey(getStyle(el));
  for (const c of Array.from(body.querySelectorAll('*'))) {
    if (out.length >= limit) break;
    if (c === el || excluded(c) || NON_TEXT.has(c.localName) || !hasDirectText(c)) continue;
    if (textStyleKey(getStyle(c)) === key) out.push(c);
  }
  return out;
}

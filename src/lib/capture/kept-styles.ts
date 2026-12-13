import type { StyleLike } from '../types';
import { CAPTURE_PROPERTIES } from './properties';
import type { Declarations } from './types';

const SIDES = ['top', 'right', 'bottom', 'left'] as const;
const NO_LINE = new Set(['', 'none', 'hidden']);

/** The style's values for these properties, copied so later DOM changes cannot alter them. */
export function snapshotStyle(style: StyleLike, properties: readonly string[]): StyleLike {
  const values = new Map(properties.map((p) => [p, style.getPropertyValue(p)] as const));
  return { getPropertyValue: (p) => values.get(p) ?? '' };
}

/** Drops colours of lines that are not drawn (a border with style none still reports a colour). */
export function pruneUndrawn(decl: Declarations, style: StyleLike): Declarations {
  const out: Declarations = { ...decl };
  const get = (p: string) => style.getPropertyValue(p).trim();
  for (const side of SIDES) {
    if (NO_LINE.has(get(`border-${side}-style`))) delete out[`border-${side}-color`];
  }
  if (NO_LINE.has(get('outline-style'))) {
    delete out['outline-color'];
    delete out['outline-offset'];
  }
  if (NO_LINE.has(get('text-decoration-line'))) {
    delete out['text-decoration-color'];
    delete out['text-decoration-style'];
    delete out['text-decoration-thickness'];
  }
  return out;
}

/** Properties whose computed value differs from the browser default for the same tag. */
export function keptStyles(
  style: StyleLike,
  defaults: StyleLike,
  properties: readonly string[] = CAPTURE_PROPERTIES,
): Declarations {
  const out: Declarations = {};
  for (const p of properties) {
    const value = style.getPropertyValue(p).trim();
    if (value !== '' && value !== defaults.getPropertyValue(p).trim()) out[p] = value;
  }
  return pruneUndrawn(out, style);
}

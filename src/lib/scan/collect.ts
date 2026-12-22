import { extractColorTokens, parseCssColor } from '../color';
import { hasDirectText } from '../element-tree';
import type { RGBA } from '../types';
import type { ColorRole, ColorUse, ElementValues, StyleLike } from './types';

const SIDES = ['top', 'right', 'bottom', 'left'] as const;
const CORNERS = ['top-left', 'top-right', 'bottom-right', 'bottom-left'] as const;
const FORM_TAGS = new Set(['input', 'textarea', 'select', 'button']);
const SVG_PAINTED = new Set(['path', 'rect', 'circle', 'ellipse', 'polygon', 'polyline', 'line', 'text', 'tspan']);
const GAP_DISPLAYS = new Set(['flex', 'inline-flex', 'grid', 'inline-grid']);
const BLOCK_DISPLAYS = new Set(['block', 'flex', 'grid', 'table', 'flow-root']);

export const roundHalf = (n: number): number => Math.round(n * 2) / 2;
/** Letter-spacing is often a fraction of a pixel, so it keeps 0.001px. `+ 0` turns -0 into 0. */
const roundFine = (n: number): number => Math.round(n * 1000) / 1000 + 0;

const num = (value: string): number => {
  const n = parseFloat(value);
  return Number.isFinite(n) ? n : 0;
};

export function collectElement(
  el: Element,
  style: StyleLike,
  size: { width: number; height: number },
  renderedFamily: (stack: string) => string,
): ElementValues | null {
  const get = (p: string) => style.getPropertyValue(p).trim();
  const visibility = get('visibility');
  if (visibility === 'hidden' || visibility === 'collapse') return null;
  if (get('opacity') !== '' && num(get('opacity')) === 0) return null;
  if (size.width === 0 && size.height === 0) return null;

  const colors: ColorUse[] = [];
  const seen = new Set<string>();
  const add = (role: ColorRole, value: string) => {
    const color: RGBA | null = parseCssColor(value);
    if (!color || color.a === 0) return;
    const key = `${role}:${color.r},${color.g},${color.b},${color.a}`;
    if (seen.has(key)) return;
    seen.add(key);
    colors.push({ role, color });
  };

  const tag = el.localName;
  const direct = hasDirectText(el);
  if (direct || FORM_TAGS.has(tag)) add('text', get('color'));

  add('background', get('background-color'));
  for (const token of extractColorTokens(get('background-image'))) add('background', token);

  const svgPainted = SVG_PAINTED.has(tag) && el.namespaceURI === 'http://www.w3.org/2000/svg';
  if (svgPainted && get('fill') !== 'none') add('background', get('fill'));

  for (const side of SIDES) {
    const drawn = num(get(`border-${side}-width`)) > 0 && !['none', 'hidden', ''].includes(get(`border-${side}-style`));
    if (drawn) add('border', get(`border-${side}-color`));
  }
  if (get('outline-style') !== 'none' && get('outline-style') !== '' && num(get('outline-width')) > 0) {
    add('border', get('outline-color'));
  }
  if (svgPainted && get('stroke') !== 'none' && num(get('stroke-width')) > 0) add('border', get('stroke'));

  for (const token of extractColorTokens(get('box-shadow'))) add('shadow', token);
  for (const token of extractColorTokens(get('text-shadow'))) add('shadow', token);

  const lengthOrNormal = (value: string, round: (n: number) => number): number | 'normal' =>
    value === 'normal' || value === '' ? 'normal' : round(num(value));
  const text = direct
    ? {
        tag,
        family: renderedFamily(get('font-family')),
        size: roundHalf(num(get('font-size'))),
        weight: parseInt(get('font-weight'), 10) || 400,
        lineHeight: lengthOrNormal(get('line-height'), roundHalf),
        letterSpacing: lengthOrNormal(get('letter-spacing'), roundFine),
      }
    : null;

  const display = get('display');
  const spacing: number[] = [];
  const push = (value: string) => {
    const n = num(value);
    if (n > 0) spacing.push(roundHalf(n));
  };
  for (const side of SIDES) push(get(`padding-${side}`));
  const ml = get('margin-left');
  const mr = get('margin-right');
  const autoCentred = ml === mr && num(ml) > 0 && BLOCK_DISPLAYS.has(display);
  for (const side of SIDES) {
    if (autoCentred && (side === 'left' || side === 'right')) continue;
    push(get(`margin-${side}`));
  }
  if (GAP_DISPLAYS.has(display)) {
    push(get('row-gap'));
    push(get('column-gap'));
  }

  const radius: string[] = [];
  for (const corner of CORNERS) {
    const first = get(`border-${corner}-radius`).split(/\s+/)[0] ?? '';
    if (first.endsWith('%')) {
      if (num(first) > 0) radius.push(first);
    } else if (num(first) > 0) {
      radius.push(`${roundHalf(num(first))}px`);
    }
  }

  return { colors, text, spacing, radius };
}

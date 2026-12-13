import { extractColorTokens, formatAs, parseCssColor, type ColorFormat } from './color';
import { collapseSides, radiusShorthand } from './style-edit';
import type { StyleLike } from './types';

const SIDES = ['top', 'right', 'bottom', 'left'] as const;
const CORNERS = ['top-left', 'top-right', 'bottom-right', 'bottom-left'] as const;
type Four = [string, string, string, string];

const isZero = (v: string) => v === '' || parseFloat(v) === 0;

/** Every colour token in a value (also inside gradients and shadows), written in `format`. */
function recolor(value: string, format: ColorFormat): string {
  let out = value;
  for (const token of new Set(extractColorTokens(value))) {
    const c = parseCssColor(token);
    if (c) out = out.split(token).join(formatAs(c, format));
  }
  return out;
}

/** Skip a value when it is empty or one of the property's initial values. */
const unless = (value: string, ...initial: string[]) => (value === '' || initial.includes(value) ? null : value);

/**
 * The element's own look as one CSS rule, from its computed style: text, colours,
 * spacing, border, radius, shadow and flex/grid layout. Initial values are skipped.
 * Width and height are left out on purpose: they depend on the page around the element.
 */
export function elementCss(style: StyleLike, selector: string, format: ColorFormat): string {
  const get = (p: string) => style.getPropertyValue(p).trim();
  const lines: [string, string | null][] = [];
  const add = (property: string, value: string | null) => lines.push([property, value]);
  const color = (p: string) => {
    const c = parseCssColor(get(p) || 'transparent');
    return c && c.a > 0 ? formatAs(c, format) : null;
  };

  // Text: what a designer always wants to see, even when inherited.
  add('color', color('color'));
  add('font-family', unless(get('font-family')));
  add('font-size', unless(get('font-size')));
  add('font-weight', unless(get('font-weight')));
  add('font-style', unless(get('font-style'), 'normal'));
  add('line-height', unless(get('line-height'), 'normal'));
  add('letter-spacing', unless(get('letter-spacing'), 'normal'));
  add('text-transform', unless(get('text-transform'), 'none'));
  add('text-align', unless(get('text-align'), 'start', 'left'));
  add('text-decoration', unless(get('text-decoration-line'), 'none'));

  // Layout
  const display = get('display');
  const flex = display === 'flex' || display === 'inline-flex';
  const grid = display === 'grid' || display === 'inline-grid';
  add('display', unless(display, 'block', 'inline'));
  if (flex) {
    add('flex-direction', unless(get('flex-direction'), 'row'));
    add('flex-wrap', unless(get('flex-wrap'), 'nowrap'));
  }
  if (grid) add('grid-template-columns', unless(get('grid-template-columns'), 'none'));
  if (flex || grid) {
    add('justify-content', unless(get('justify-content'), 'normal', 'flex-start', 'start'));
    add('align-items', unless(get('align-items'), 'normal', 'stretch'));
    const row = get('row-gap');
    const column = get('column-gap');
    if (!(isZero(row) || row === 'normal') || !(isZero(column) || column === 'normal')) {
      add('gap', row === column ? row : `${row} ${column}`);
    }
  }

  // Box
  for (const box of ['padding', 'margin']) {
    const values = SIDES.map((s) => get(`${box}-${s}`) || '0px') as Four;
    if (!values.every(isZero)) add(box, collapseSides(values));
  }
  const borders = SIDES.map((s) => {
    const width = get(`border-${s}-width`);
    const kind = get(`border-${s}-style`);
    if (isZero(width) || kind === '' || kind === 'none' || kind === 'hidden') return null;
    return `${width} ${kind} ${color(`border-${s}-color`) ?? 'transparent'}`;
  });
  if (borders.every((b) => b !== null && b === borders[0])) {
    add('border', borders[0] ?? null);
  } else {
    SIDES.forEach((s, i) => add(`border-${s}`, borders[i] ?? null));
  }
  const radii = CORNERS.map((c) => get(`border-${c}-radius`) || '0px') as Four;
  if (!radii.every(isZero)) add('border-radius', radiusShorthand(radii));

  // Paint
  add('background-color', color('background-color'));
  const image = unless(get('background-image'), 'none');
  add('background-image', image && recolor(image, format));
  const shadow = unless(get('box-shadow'), 'none');
  add('box-shadow', shadow && recolor(shadow, format));
  add('opacity', unless(get('opacity'), '1'));

  const body = lines.filter(([, v]) => v !== null).map(([p, v]) => `  ${p}: ${v};`);
  return [`${selector} {`, ...body, '}'].join('\n');
}

/** A readable selector for the copied rule: the first class, else the tag name. */
export function cssSelectorFor(el: Element): string {
  const first = el.classList[0];
  return first ? `.${CSS.escape(first)}` : el.tagName.toLowerCase();
}

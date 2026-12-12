import { parseCssColor } from './color';
import type { Crumb, StyleLike } from './types';

export type GetStyle = (el: Element) => StyleLike;

const NON_VISUAL = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT', 'LINK', 'META']);
const SIDES = ['top', 'right', 'bottom', 'left'];

const defaultGetStyle: GetStyle = (el) =>
  (el.ownerDocument.defaultView ?? window).getComputedStyle(el);

export function hasDirectText(el: Element): boolean {
  return Array.from(el.childNodes).some(
    (node) => node.nodeType === 3 && (node.textContent ?? '').trim() !== '',
  );
}

/** True when the element or any descendant holds non-blank text outside script, style and similar code tags. */
export function hasVisibleText(el: Element): boolean {
  if (NON_VISUAL.has(el.tagName.toUpperCase())) return false;
  return Array.from(el.childNodes).some((node) =>
    node.nodeType === 3 ? (node.textContent ?? '').trim() !== '' : node.nodeType === 1 && hasVisibleText(node as Element),
  );
}

function visualChildren(el: Element): Element[] {
  return Array.from(el.children).filter((child) => !NON_VISUAL.has(child.tagName.toUpperCase()));
}

const allZero = (style: StyleLike, properties: string[]): boolean =>
  properties.every((p) => (parseFloat(style.getPropertyValue(p)) || 0) === 0);

export function isInvisibleWrapper(el: Element, style: StyleLike): boolean {
  if (visualChildren(el).length === 0 || hasDirectText(el)) return false;
  if (!allZero(style, SIDES.map((s) => `padding-${s}`))) return false;
  if (!allZero(style, SIDES.map((s) => `border-${s}-width`))) return false;
  const bg = parseCssColor(style.getPropertyValue('background-color') || 'transparent');
  if (!bg || bg.a > 0) return false;
  const image = style.getPropertyValue('background-image');
  if (image && image !== 'none') return false;
  const shadow = style.getPropertyValue('box-shadow');
  if (shadow && shadow !== 'none') return false;
  return true;
}

export function getParentTarget(el: Element, getStyle: GetStyle = defaultGetStyle): Element | null {
  const doc = el.ownerDocument;
  let current = el.parentElement;
  while (current && current !== doc.body && isInvisibleWrapper(current, getStyle(current))) {
    current = current.parentElement;
  }
  if (!current || current === doc.documentElement) return null;
  return current;
}

export function getChildTarget(el: Element, getStyle: GetStyle = defaultGetStyle): Element | null {
  let current: Element | undefined = visualChildren(el)[0];
  while (current && isInvisibleWrapper(current, getStyle(current))) {
    current = visualChildren(current)[0];
  }
  return current ?? null;
}

export function elementLabel(el: Element): string {
  const tag = el.tagName.toLowerCase();
  if (el.id) return `${tag}#${el.id}`;
  const classes = Array.from(el.classList).slice(0, 2);
  return classes.length > 0 ? `${tag}.${classes.join('.')}` : tag;
}

export function getBreadcrumb(el: Element): Crumb[] {
  const root = el.ownerDocument.documentElement;
  const crumbs: Crumb[] = [];
  let current: Element | null = el;
  while (current && current !== root) {
    crumbs.unshift({ element: current, label: elementLabel(current) });
    current = current.parentElement;
  }
  return crumbs;
}

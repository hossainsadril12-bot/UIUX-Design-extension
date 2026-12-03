import type { Edges } from './types';

export function formatNumber(n: number, digits = 2): string {
  const factor = 10 ** digits;
  return String(Math.round(n * factor) / factor);
}

export function formatPx(px: number): string {
  return `${formatNumber(px)}px`;
}

export function pxToRem(px: number, rootFontSize: number): string {
  if (!(rootFontSize > 0)) return '0rem';
  return `${formatNumber(px / rootFontSize, 3)}rem`;
}

export function edgesShorthand(edges: Edges, format: (n: number) => string): string {
  const t = format(edges.top);
  const r = format(edges.right);
  const b = format(edges.bottom);
  const l = format(edges.left);
  if (t === r && r === b && b === l) return t;
  if (t === b && r === l) return `${t} ${r}`;
  if (r === l) return `${t} ${r} ${b}`;
  return `${t} ${r} ${b} ${l}`;
}

export function readRootFontSize(doc: Document = document): number {
  const view = doc.defaultView ?? window;
  const value = parseFloat(view.getComputedStyle(doc.documentElement).fontSize);
  return Number.isFinite(value) && value > 0 ? value : 16;
}

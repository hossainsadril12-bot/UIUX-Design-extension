export type SpacingProp =
  | 'padding-top'
  | 'padding-right'
  | 'padding-bottom'
  | 'padding-left'
  | 'margin-top'
  | 'margin-right'
  | 'margin-bottom'
  | 'margin-left'
  | 'row-gap'
  | 'column-gap';

export const SPACING_PROPS: readonly SpacingProp[] = [
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'margin-top',
  'margin-right',
  'margin-bottom',
  'margin-left',
  'row-gap',
  'column-gap',
];

const LENGTH = /^\s*(-?(?:\d+\.?\d*|\.\d+))\s*(px|rem)?\s*$/i;

/** Parse "12", "12px" or "1.5rem" into CSS px. Returns null for anything else. */
export function parseLength(input: string, rootFontSize: number): number | null {
  const match = LENGTH.exec(input);
  if (!match) return null;
  const n = parseFloat(match[1] ?? '');
  if (!Number.isFinite(n)) return null;
  return match[2]?.toLowerCase() === 'rem' ? n * rootFontSize : n;
}

export function allowsNegative(prop: SpacingProp): boolean {
  return prop.startsWith('margin-');
}

export function clampSpacing(prop: SpacingProp, px: number): number {
  const value = allowsNegative(prop) ? px : Math.max(0, px);
  return Math.round(value * 100) / 100;
}

export function nudge(px: number, direction: 1 | -1, shift: boolean): number {
  return px + direction * (shift ? 10 : 1);
}

import { isGenericFamily } from '../typography';
import type { ScanEntry, TextStyle } from './types';

export interface TypeStyleRow extends TextStyle {
  tag: string;
  count: number;
  elements: Element[];
}

const WEIGHTS: Record<number, string> = {
  100: 'Thin',
  200: 'Extra Light',
  300: 'Light',
  400: 'Regular',
  500: 'Medium',
  600: 'Semibold',
  700: 'Bold',
  800: 'Extra Bold',
  900: 'Black',
};

export const weightName = (weight: number): string => WEIGHTS[weight] ?? String(weight);

const keyOf = (t: TextStyle) => [t.family, t.size, t.weight, t.lineHeight, t.letterSpacing].join('|');

export function buildTypeStyles(entries: readonly ScanEntry[]): TypeStyleRow[] {
  const groups = new Map<string, { style: TextStyle; elements: Element[]; tags: Map<string, number> }>();
  for (const { element, values } of entries) {
    const t = values.text;
    if (!t) continue;
    const key = keyOf(t);
    let g = groups.get(key);
    if (!g) {
      g = {
        style: { family: t.family, size: t.size, weight: t.weight, lineHeight: t.lineHeight, letterSpacing: t.letterSpacing },
        elements: [],
        tags: new Map(),
      };
      groups.set(key, g);
    }
    g.elements.push(element);
    g.tags.set(t.tag, (g.tags.get(t.tag) ?? 0) + 1);
  }
  const rows: TypeStyleRow[] = [];
  for (const g of groups.values()) {
    let tag = '';
    let best = 0;
    for (const [name, n] of g.tags) {
      if (n > best) {
        tag = name;
        best = n;
      }
    }
    rows.push({ ...g.style, tag, count: g.elements.length, elements: g.elements });
  }
  return rows.sort((a, b) => b.size - a.size || b.weight - a.weight || b.count - a.count);
}

const signed = (n: number) => (n >= 0 ? `+${n}px` : `${n}px`);

export function typeStyleLabel(row: TextStyle): string {
  const base = `${row.family} ${row.size}/${row.lineHeight} ${weightName(row.weight)}`;
  return row.letterSpacing === 'normal' ? base : `${base} ${signed(row.letterSpacing)}`;
}

export function cssFamily(family: string): string {
  if (isGenericFamily(family)) return family;
  return `"${family.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/[\r\n\f]/g, ' ')}"`;
}

export function typeStyleCss(row: TextStyle): string {
  const family = isGenericFamily(row.family) ? cssFamily(row.family) : `${cssFamily(row.family)}, sans-serif`;
  const lines = [
    `font-family: ${family};`,
    `font-size: ${row.size}px;`,
    `font-weight: ${row.weight};`,
    `line-height: ${row.lineHeight === 'normal' ? 'normal' : `${row.lineHeight}px`};`,
  ];
  if (row.letterSpacing !== 'normal') lines.push(`letter-spacing: ${row.letterSpacing}px;`);
  return lines.join('\n');
}

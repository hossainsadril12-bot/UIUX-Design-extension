import { formatAs } from '../color';
import type { ColorFormat } from '../color-format';
import { isGenericFamily } from '../typography';
import type { Palette } from './palette';
import type { ScaleChip } from './scales';
import { cssFamily, type TypeStyleRow } from './type-styles';

export interface CssExportInput {
  host: string;
  /** 'YYYY-MM-DD' */
  date: string;
  palette: Palette;
  typeStyles: readonly TypeStyleRow[];
  spacing: readonly ScaleChip[];
  radius: readonly ScaleChip[];
  format: ColorFormat;
}

/** Safe text for inside a CSS comment: comment-close sequences removed, line breaks become spaces. */
export function commentSafe(text: string): string {
  let out = text;
  while (out.includes('*/')) out = out.split('*/').join('');
  return out.replace(/[\r\n\f]/g, ' ');
}

/** Tag usable in a custom property name, else 'text'. */
export function safeTag(tag: string): string {
  const lower = tag.toLowerCase();
  return /^[a-z][a-z0-9-]*$/.test(lower) ? lower : 'text';
}

export function buildCssVariables(input: CssExportInput): string {
  const lines: string[] = [':root {', `  /* Pixel Lens page scan: ${commentSafe(input.host)}, ${commentSafe(input.date)} */`];
  const colors: [string, keyof Palette][] = [
    ['accent', 'accent'],
    ['text', 'text'],
    ['bg', 'background'],
    ['border', 'border'],
  ];
  for (const [prefix, group] of colors) {
    input.palette[group].forEach((row, i) => lines.push(`  --${prefix}-${i + 1}: ${formatAs(row.lead, input.format)};`));
  }
  const used = new Map<string, number>();
  for (const row of input.typeStyles) {
    const tag = safeTag(row.tag);
    const n = (used.get(tag) ?? 0) + 1;
    used.set(tag, n);
    const name = n === 1 ? tag : `${tag}-${n}`;
    const family = isGenericFamily(row.family) ? cssFamily(row.family) : `${cssFamily(row.family)}, sans-serif`;
    lines.push(`  --font-${name}-family: ${family};`);
    lines.push(`  --font-${name}-size: ${row.size}px;`);
    lines.push(`  --font-${name}-line-height: ${row.lineHeight === 'normal' ? 'normal' : `${row.lineHeight}px`};`);
    lines.push(`  --font-${name}-weight: ${row.weight};`);
    if (row.letterSpacing !== 'normal') lines.push(`  --font-${name}-letter-spacing: ${row.letterSpacing}px;`);
  }
  input.spacing.forEach((chip, i) => lines.push(`  --space-${i + 1}: ${chip.value};`));
  input.radius.forEach((chip, i) => lines.push(`  --radius-${i + 1}: ${chip.value};`));
  lines.push('}');
  return lines.join('\n');
}

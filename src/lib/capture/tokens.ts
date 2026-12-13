import { extractColorTokens, parseCssColor, toHex, toOklchString } from '../color';
import { findGoogleFont } from '../google-fonts';
import { walkNodes } from './classes';
import type { CaptureNode, ColorToken, Declarations, DesignTokens, FontSourceLabel, FontToken } from './types';

export interface TokenLookups {
  variableFor: (node: CaptureNode, property: string) => string | null;
  fontSource: (family: string) => FontSourceLabel;
}

const SPACING = /^(?:(?:margin|padding)-(?:top|right|bottom|left)|row-gap|column-gap)$/;
const RADIUS = /^border-(?:top|bottom)-(?:left|right)-radius$/;
const SHADOWS = new Set(['box-shadow', 'text-shadow']);
const NOT_A_LENGTH = new Set(['', 'auto', 'normal', 'none']);
const isZero = (value: string) => /^0(?:px)?(?:\s+0(?:px)?)?$/.test(value);

/** Distinct values sorted by their number; values that are not numbers go last, alphabetically. */
export function sortLengths(values: Iterable<string>): string[] {
  const key = (v: string): [number, number] => {
    const n = parseFloat(v);
    return Number.isNaN(n) ? [1, 0] : [0, n];
  };
  return Array.from(new Set(values)).sort((a, b) => {
    const [ga, na] = key(a);
    const [gb, nb] = key(b);
    return ga - gb || na - nb || a.localeCompare(b);
  });
}

/** A Google Fonts stylesheet URL for a family in the bundled Google list, with the weights it has. */
export function googleFontLink(family: string, weights: readonly string[]): string | null {
  const font = findGoogleFont(family);
  if (!font) return null;
  const wanted = weights.map(Number).filter((w) => font.weights.includes(w));
  const list = Array.from(new Set(wanted.length > 0 ? wanted : font.weights)).sort((a, b) => a - b);
  return `https://fonts.googleapis.com/css2?family=${font.family.replace(/ /g, '+')}:wght@${list.join(';')}&display=swap`;
}

type ColorEntry = { oklch: string; uses: number; first: { node: CaptureNode; property: string } | null };

export function extractTokens(roots: readonly CaptureNode[], lookups: TokenLookups): DesignTokens {
  const colors = new Map<string, ColorEntry>();
  const spacing: string[] = [];
  const radii: string[] = [];
  const shadows: string[] = [];
  const fonts = new Map<string, { weights: Set<string>; uses: number }>();

  /** own: the element's own styles (a CSS variable lookup makes sense); false for pseudo and states. */
  const scan = (node: CaptureNode, decl: Declarations, own: boolean) => {
    for (const [property, raw] of Object.entries(decl)) {
      const value = raw.replace(/\s*!important$/, '');
      for (const token of extractColorTokens(value)) {
        const rgba = parseCssColor(token);
        if (!rgba || rgba.a === 0) continue;
        const hex = toHex(rgba);
        const entry = colors.get(hex) ?? { oklch: toOklchString(rgba), uses: 0, first: null };
        entry.uses += 1;
        if (own && entry.first === null) entry.first = { node, property };
        colors.set(hex, entry);
      }
      if (SPACING.test(property) && !NOT_A_LENGTH.has(value) && !isZero(value)) spacing.push(value);
      if (RADIUS.test(property) && !isZero(value)) radii.push(value);
      if (SHADOWS.has(property) && value !== 'none') shadows.push(value);
    }
  };

  for (const root of roots) {
    walkNodes(root, (node) => {
      scan(node, node.styles, true);
      for (const p of node.pseudo) scan(node, p.styles, false);
      for (const decl of Object.values(node.states)) if (decl) scan(node, decl, false);
      if (node.font) {
        const font = fonts.get(node.font.family) ?? { weights: new Set<string>(), uses: 0 };
        font.weights.add(node.font.weight);
        font.uses += 1;
        fonts.set(node.font.family, font);
      }
    });
  }

  const colorList: ColorToken[] = Array.from(colors, ([hex, c]) => ({
    hex,
    oklch: c.oklch,
    variable: c.first ? lookups.variableFor(c.first.node, c.first.property) : null,
    uses: c.uses,
  })).sort((a, b) => b.uses - a.uses);

  const fontList: FontToken[] = Array.from(fonts, ([family, f]) => {
    const weights = Array.from(f.weights).sort((a, b) => parseFloat(a) - parseFloat(b));
    return { family, weights, source: lookups.fontSource(family), googleHref: googleFontLink(family, weights), uses: f.uses };
  }).sort((a, b) => b.uses - a.uses);

  return {
    colors: colorList,
    fonts: fontList,
    spacing: sortLengths(spacing),
    radii: sortLengths(radii),
    shadows: Array.from(new Set(shadows)).sort(),
  };
}

import { toHex } from './color';
import { parseLength } from './style-edit';
import { isGenericFamily, normalizeFamily } from './typography';
import type { RGBA } from './types';

const BARE_NUMBER = /^\s*(-?(?:\d+\.?\d*|\.\d+))\s*$/;
const LETTER = /^\s*(-?(?:\d+\.?\d*|\.\d+))\s*(px|em)?\s*$/i;
const FAMILY_NAME = /^[A-Za-z0-9][A-Za-z0-9 _.-]{0,63}$/;
const UNITLESS_LIMIT = 5;

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const round = (n: number, digits: number) => {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
};
const pxRange = (px: number) => round(clamp(px, 1, 1000), 2);

export const FONT_WEIGHTS: readonly number[] = [100, 200, 300, 400, 500, 600, 700, 800, 900];

export function parseFontSize(input: string, rootFontSize: number): number | null {
  const px = parseLength(input, rootFontSize);
  if (px === null || !(px > 0)) return null;
  return pxRange(px);
}

export function parseLineHeight(input: string, rootFontSize: number): string | null {
  const text = input.trim().toLowerCase();
  if (text === 'normal') return 'normal';
  const bare = BARE_NUMBER.exec(text);
  if (bare) {
    const n = parseFloat(bare[1] ?? '');
    if (!Number.isFinite(n) || n <= 0) return null;
    return n < UNITLESS_LIMIT ? String(round(n, 2)) : `${pxRange(n)}px`;
  }
  const px = parseLength(text, rootFontSize);
  if (px === null || !(px > 0)) return null;
  return `${pxRange(px)}px`;
}

export function parseLetterSpacing(input: string): string | null {
  const match = LETTER.exec(input);
  if (!match) return null;
  const n = parseFloat(match[1] ?? '');
  if (!Number.isFinite(n)) return null;
  if (match[2]?.toLowerCase() === 'em') return `${round(clamp(n, -5, 5), 3)}em`;
  return `${round(clamp(n, -100, 100), 2)}px`;
}

export function cleanFamilyName(input: string): string | null {
  const name = input.trim().replace(/\s+/g, ' ');
  return FAMILY_NAME.test(name) ? name : null;
}

export function genericOf(families: readonly string[]): string {
  const generic = [...families].reverse().find(isGenericFamily);
  return generic ? normalizeFamily(generic) : 'sans-serif';
}

export function fontFamilyValue(name: string, generic: string): string | null {
  const clean = cleanFamilyName(name);
  if (!clean) return null;
  const fallback = isGenericFamily(generic) ? normalizeFamily(generic) : 'sans-serif';
  return `"${clean}", ${fallback}`;
}

export function colorValue(c: RGBA): string {
  return toHex(c);
}

export function nudgeValue(n: number, direction: 1 | -1, shift: boolean, step: number): number {
  return round(n + direction * step * (shift ? 10 : 1), 3);
}

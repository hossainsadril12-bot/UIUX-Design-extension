// src/lib/google-fonts.ts
import data from './google-fonts.json';
import { parseFontFamilyList } from './typography';

export interface GoogleFont {
  family: string;
  category: string;
  weights: number[];
}

export const GOOGLE_FONTS: readonly GoogleFont[] = data as GoogleFont[];
export const FONT_LINK_ATTR = 'data-pixel-lens-font';

const byName = new Map(GOOGLE_FONTS.map((f) => [f.family.toLowerCase(), f]));

export function findGoogleFont(name: string): GoogleFont | null {
  return byName.get(name.trim().toLowerCase()) ?? null;
}

export function searchGoogleFonts(query: string, limit = 20): GoogleFont[] {
  const q = query.trim().toLowerCase();
  if (q === '') return GOOGLE_FONTS.slice(0, limit);
  const prefix: GoogleFont[] = [];
  const contains: GoogleFont[] = [];
  for (const f of GOOGLE_FONTS) {
    const name = f.family.toLowerCase();
    if (name.startsWith(q)) prefix.push(f);
    else if (name.includes(q)) contains.push(f);
  }
  return [...prefix, ...contains].slice(0, limit);
}

export function genericForCategory(category: string): string {
  switch (category) {
    case 'Serif':
      return 'serif';
    case 'Monospace':
      return 'monospace';
    case 'Handwriting':
      return 'cursive';
    default:
      return 'sans-serif';
  }
}

export function googleFontHref(font: GoogleFont): string {
  const family = font.family.replace(/ /g, '+');
  return `https://fonts.googleapis.com/css2?family=${family}:wght@${font.weights.join(';')}&display=swap`;
}

export function syncFontLinks(doc: Document, families: readonly string[]): void {
  const wanted = new Map<string, GoogleFont>();
  for (const name of families) {
    const font = findGoogleFont(name);
    if (font) wanted.set(font.family, font);
  }
  const head = doc.head;
  if (!head) return;
  for (const link of Array.from(head.querySelectorAll<HTMLLinkElement>(`link[${FONT_LINK_ATTR}]`))) {
    const name = link.getAttribute(FONT_LINK_ATTR) ?? '';
    if (wanted.has(name)) wanted.delete(name);
    else link.remove();
  }
  for (const font of wanted.values()) {
    const link = doc.createElement('link');
    link.rel = 'stylesheet';
    link.href = googleFontHref(font);
    link.setAttribute(FONT_LINK_ATTR, font.family);
    head.appendChild(link);
  }
}

export function familiesInEdits(summaries: readonly { property: string; value: string }[]): string[] {
  return summaries
    .filter((s) => s.property === 'font-family')
    .map((s) => parseFontFamilyList(s.value)[0] ?? '')
    .filter((name) => name !== '');
}

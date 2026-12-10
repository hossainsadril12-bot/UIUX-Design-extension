// src/lib/font-status.ts
import { fontLinkFor } from './google-fonts';
import { isGenericFamily, normalizeFamily } from './typography';

export type FontStatus = 'ok' | 'blocked' | 'missing';

export const ALL_WEIGHTS: readonly number[] = [100, 200, 300, 400, 500, 600, 700, 800, 900];

interface FaceLike {
  family: string;
  weight: string;
}

const facesOf = (doc: Document): FaceLike[] => {
  const out: FaceLike[] = [];
  doc.fonts?.forEach((face) => out.push(face));
  return out;
};

export function waitForLink(link: HTMLLinkElement, timeoutMs: number): Promise<boolean> {
  if (link.sheet) return Promise.resolve(true);
  return new Promise((resolve) => {
    const done = (ok: boolean) => {
      clearTimeout(timer);
      link.removeEventListener('load', onLoad);
      link.removeEventListener('error', onError);
      resolve(ok);
    };
    const onLoad = () => done(true);
    const onError = () => done(false);
    const timer = setTimeout(() => done(false), timeoutMs);
    link.addEventListener('load', onLoad);
    link.addEventListener('error', onError);
  });
}

export async function googleFontStatus(doc: Document, family: string, timeoutMs = 5000): Promise<FontStatus> {
  const link = fontLinkFor(doc, family);
  if (!link || !(await waitForLink(link, timeoutMs))) return 'blocked';
  try {
    const faces = await doc.fonts.load(`16px "${family}"`);
    return faces.length > 0 ? 'ok' : 'blocked';
  } catch {
    return 'blocked';
  }
}

export function localFontStatus(family: string, isAvailable: (family: string) => boolean): FontStatus {
  return isAvailable(family) ? 'ok' : 'missing';
}

const WEIGHT_KEYWORDS: Record<string, number> = { normal: 400, bold: 700 };
const weightNumber = (token: string): number => WEIGHT_KEYWORDS[token] ?? Number(token);

export function pageFontWeights(doc: Document, family: string): number[] {
  const key = normalizeFamily(family);
  const weights = new Set<number>();
  for (const face of facesOf(doc)) {
    if (normalizeFamily(face.family) !== key) continue;
    const [lo = NaN, hi = lo] = face.weight.trim().toLowerCase().split(/\s+/).map(weightNumber);
    for (const w of ALL_WEIGHTS) if (w >= lo && w <= hi) weights.add(w);
  }
  return [...weights].sort((a, b) => a - b);
}

export function pageFontFamilies(doc: Document): string[] {
  const names = new Map<string, string>();
  for (const face of facesOf(doc)) {
    const name = face.family.trim().replace(/^["']|["']$/g, '');
    if (name && !isGenericFamily(name)) names.set(name.toLowerCase(), name);
  }
  return [...names.values()].sort((a, b) => a.localeCompare(b));
}

interface LocalFontWindow {
  queryLocalFonts: () => Promise<{ family: string }[]>;
}

export function hasLocalFontAccess(win: Window = window): boolean {
  return 'queryLocalFonts' in win;
}

export async function listLocalFamilies(win: Window = window): Promise<string[]> {
  try {
    const fonts = await (win as unknown as LocalFontWindow).queryLocalFonts();
    return [...new Set(fonts.map((f) => f.family))].sort((a, b) => a.localeCompare(b));
  } catch {
    return [];
  }
}

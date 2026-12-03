import { walkRules } from './css-rules';
import { normalizeFamily } from './typography';
import type { FontFaceInput, FontInputs } from './types';

const FONT_FACE_RULE = 5;
const IMPORT_RULE = 3;

export function collectFontInputs(doc: Document = document): FontInputs {
  const hrefs = new Set<string>();
  doc.querySelectorAll<HTMLLinkElement>('link[rel~="stylesheet"][href]').forEach((link) => {
    hrefs.add(link.href);
  });
  for (const sheet of Array.from(doc.styleSheets)) {
    if (sheet.href) hrefs.add(sheet.href);
  }

  const fontFaces: FontFaceInput[] = [];
  walkRules(doc, (rule) => {
    if (rule.type === IMPORT_RULE) {
      const href = (rule as CSSImportRule).href;
      try {
        hrefs.add(new URL(href, rule.parentStyleSheet?.href ?? doc.baseURI).href);
      } catch {
        // ignore malformed @import
      }
    }
    if (rule.type === FONT_FACE_RULE) {
      const style = (rule as CSSFontFaceRule).style;
      fontFaces.push({
        family: style.getPropertyValue('font-family'),
        src: style.getPropertyValue('src'),
        baseUrl: rule.parentStyleSheet?.href ?? doc.baseURI,
      });
    }
  });

  const webFontFamilies: string[] = [];
  doc.fonts.forEach((face) => webFontFamilies.push(face.family));

  return { stylesheetHrefs: Array.from(hrefs), fontFaces, webFontFamilies };
}

const SAMPLE = 'mmmmmmmmmmlliWW@#0123456789';
const BASES = ['monospace', 'serif', 'sans-serif'];

export function createFontAvailability(doc: Document = document): (family: string) => boolean {
  const cache = new Map<string, boolean>();
  const ctx = doc.createElement('canvas').getContext('2d');
  const width = (font: string): number => {
    if (!ctx) return 0;
    ctx.font = font;
    return ctx.measureText(SAMPLE).width;
  };

  return (family) => {
    const key = normalizeFamily(family);
    const cached = cache.get(key);
    if (cached !== undefined) return cached;

    const faces: FontFace[] = [];
    doc.fonts.forEach((face) => {
      if (normalizeFamily(face.family) === key) faces.push(face);
    });

    let available: boolean;
    if (faces.length > 0) {
      available = faces.some((face) => face.status === 'loaded');
    } else {
      const quoted = `"${family.replace(/"/g, '')}"`;
      available = BASES.some((base) => width(`72px ${quoted}, ${base}`) !== width(`72px ${base}`));
    }
    cache.set(key, available);
    return available;
  };
}

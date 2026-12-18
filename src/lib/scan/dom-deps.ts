import { createFontAvailability } from '../font-dom';
import { detectRenderedFont, parseFontFamilyList } from '../typography';
import type { ScanDeps } from './types';

export function createScanDeps(doc: Document, host: Element): ScanDeps {
  const view = doc.defaultView!;
  const isAvailable = createFontAvailability(doc);
  const families = new Map<string, string>();
  return {
    style: (el) => view.getComputedStyle(el),
    size: (el) => {
      const r = el.getBoundingClientRect();
      return { width: r.width, height: r.height };
    },
    renderedFamily: (stack) => {
      let family = families.get(stack);
      if (family === undefined) {
        family = detectRenderedFont(parseFontFamilyList(stack), isAvailable).rendered;
        families.set(stack, family);
      }
      return family;
    },
    skip: (el) => el === host,
  };
}

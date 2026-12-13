import { parseCssColor, toHex } from '../color';
import { collectStyleRules, findBlockedSheets } from '../css-rules';
import { findColorVariable } from '../css-vars';
import { collectFontInputs, createFontAvailability } from '../font-dom';
import type { FontSourceKind, StyleLike } from '../types';
import { detectRenderedFont, findFontSource, parseFontFamilyList } from '../typography';
import { createDeclaredSize } from './declared-size';
import { createDefaultStyles, openDefaultFrame } from './default-styles';
import { collectStateRules } from './states';
import type { CaptureDeps, CaptureMeta, FontSourceLabel } from './types';

export function sourceLabel(kind: FontSourceKind): FontSourceLabel {
  if (kind === 'google') return 'google';
  return kind === 'system' ? 'local' : 'other';
}

export function pageBackground(body: StyleLike | null, html: StyleLike | null): string {
  for (const style of [body, html]) {
    const color = style ? parseCssColor(style.getPropertyValue('background-color') || 'transparent') : null;
    if (color && color.a > 0) return toHex(color);
  }
  return '#ffffff';
}

export function readMeta(doc: Document): CaptureMeta {
  const view = doc.defaultView ?? window;
  const root = doc.documentElement;
  return {
    origin: doc.location?.origin ?? '',
    viewportWidth: view.innerWidth,
    pageWidth: Math.max(root.scrollWidth, doc.body?.scrollWidth ?? 0),
    pageHeight: Math.max(root.scrollHeight, doc.body?.scrollHeight ?? 0),
    pageBackground: pageBackground(doc.body ? view.getComputedStyle(doc.body) : null, view.getComputedStyle(root)),
  };
}

export interface CaptureSession {
  deps: CaptureDeps;
  dispose: () => void;
}

/** Real deps for one capture. Opens the default-style frame; call dispose() when done. */
export async function openCaptureSession(doc: Document, host: Element | null): Promise<CaptureSession> {
  const frame = await openDefaultFrame(doc);
  try {
    const view = doc.defaultView ?? window;
    const rules = collectStyleRules(doc);
    const fontInputs = collectFontInputs(doc);
    const isFontAvailable = createFontAvailability(doc);
    const deps: CaptureDeps = {
      getStyle: (el, pseudo) => view.getComputedStyle(el, pseudo ?? null),
      getRect: (el) => el.getBoundingClientRect(),
      defaults: createDefaultStyles(frame),
      stateRules: collectStateRules(rules),
      hasDeclaredSize: createDeclaredSize(rules),
      isExcluded: (el) => el === frame.element || (host !== null && (el === host || host.contains(el))),
      variableFor: (el, property) => findColorVariable(el, property, rules),
      fontSource: (family) => sourceLabel(findFontSource(family, fontInputs).kind),
      renderedFamily: (stack) => detectRenderedFont(parseFontFamilyList(stack), isFontAvailable).rendered,
      baseUrl: doc.baseURI,
      blockedSheets: findBlockedSheets(doc),
      meta: readMeta(doc),
    };
    return { deps, dispose: () => frame.dispose() };
  } catch (error) {
    frame.dispose();
    throw error;
  }
}

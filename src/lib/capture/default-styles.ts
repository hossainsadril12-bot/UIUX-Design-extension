import type { StyleLike } from '../types';
import { snapshotStyle } from './kept-styles';
import { DEFAULT_PROPERTIES } from './properties';
import type { DefaultStyles } from './types';

const SVG_NS = 'http://www.w3.org/2000/svg';
const FRAME_CSS = 'position:fixed;top:0;left:0;width:0;height:0;border:0;visibility:hidden;pointer-events:none;';
const FRAME_DOC = '<!DOCTYPE html><html><head></head><body></body></html>';

export interface DefaultFrame {
  /** Adds an element of this tag to the unstyled frame and returns its (live) computed style. */
  styleFor(tag: string, svg: boolean): StyleLike;
  /** The frame element itself, so a capture can leave it out. */
  readonly element: Element;
  dispose(): void;
}

/** Browser defaults per tag, read once per tag and copied. */
export function createDefaultStyles(
  frame: Pick<DefaultFrame, 'styleFor'>,
  properties: readonly string[] = DEFAULT_PROPERTIES,
): DefaultStyles {
  const cache = new Map<string, StyleLike>();
  return (tag, svg) => {
    const name = svg ? tag : tag.toLowerCase();
    const key = `${svg ? 'svg' : 'html'}:${name}`;
    let style = cache.get(key);
    if (!style) {
      style = snapshotStyle(frame.styleFor(name, svg), properties);
      cache.set(key, style);
    }
    return style;
  };
}

/**
 * A hidden, unstyled, same-origin frame (sandboxed: no scripts) in standards mode. It sits under
 * <html>, outside <body>, so a whole-page capture never sees it. Call dispose() when done.
 */
export function openDefaultFrame(doc: Document, timeoutMs = 2000): Promise<DefaultFrame> {
  const iframe = doc.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.setAttribute('sandbox', 'allow-same-origin');
  iframe.setAttribute('tabindex', '-1');
  iframe.style.cssText = FRAME_CSS;
  iframe.srcdoc = FRAME_DOC;
  return new Promise<DefaultFrame>((resolve, reject) => {
    const finish = () => {
      clearTimeout(timer);
      iframe.removeEventListener('load', onLoad);
    };
    const fail = () => {
      finish();
      iframe.remove();
      reject(new Error('Default style frame unavailable'));
    };
    const onLoad = () => {
      const frameDoc = iframe.contentDocument;
      const view = iframe.contentWindow;
      if (!frameDoc || !frameDoc.body || !view) {
        fail();
        return;
      }
      // The first load can be the initial about:blank page (quirks mode). Wait for the srcdoc page.
      if (frameDoc.compatMode === 'BackCompat') return;
      finish();
      const body = frameDoc.body;
      resolve({
        element: iframe,
        styleFor(tag, svg) {
          let el: Element;
          if (svg) {
            const root = frameDoc.createElementNS(SVG_NS, 'svg');
            body.appendChild(root);
            el = tag === 'svg' ? root : root.appendChild(frameDoc.createElementNS(SVG_NS, tag));
          } else {
            el = body.appendChild(frameDoc.createElement(tag));
          }
          return view.getComputedStyle(el);
        },
        dispose: () => iframe.remove(),
      });
    };
    const timer = setTimeout(fail, timeoutMs);
    iframe.addEventListener('load', onLoad);
    doc.documentElement.appendChild(iframe);
  });
}

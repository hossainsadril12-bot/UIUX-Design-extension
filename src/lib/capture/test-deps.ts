import { fakeStyle } from '../test-utils';
import type { CaptureDeps } from './types';

/** Parses "a: 1; b: 2" (the data-style, data-before and data-after test attributes). */
export function parseStyleAttr(text: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (text ?? '').split(';')) {
    const i = part.indexOf(':');
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}

/**
 * Capture deps for tests. Computed style comes from the element's data-style attribute (display
 * defaults to block), pseudo-elements from data-before / data-after, and rects from
 * data-rect="x,y,w,h". Browser defaults are { display: block }. Any field can be overridden.
 */
export function testDeps(overrides: Partial<CaptureDeps> = {}): CaptureDeps {
  return {
    getStyle: (el, pseudo) => {
      if (pseudo) {
        return fakeStyle(parseStyleAttr(el.getAttribute(pseudo === '::before' ? 'data-before' : 'data-after')));
      }
      return fakeStyle({ display: 'block', ...parseStyleAttr(el.getAttribute('data-style')) });
    },
    getRect: (el) => {
      const [x = 0, y = 0, width = 0, height = 0] = (el.getAttribute('data-rect') ?? '0,0,0,0').split(',').map(Number);
      return { x, y, width, height };
    },
    defaults: () => fakeStyle({ display: 'block' }),
    stateRules: [],
    hasDeclaredSize: () => ({ width: false, height: false }),
    isExcluded: () => false,
    variableFor: () => null,
    fontSource: () => 'other',
    renderedFamily: (stack) => (stack.split(',')[0] ?? '').trim().replace(/^["']|["']$/g, ''),
    baseUrl: document.baseURI,
    blockedSheets: [],
    meta: {
      origin: 'https://example.com',
      viewportWidth: 1280,
      pageWidth: 1280,
      pageHeight: 2000,
      pageBackground: '#ffffff',
    },
    ...overrides,
  };
}

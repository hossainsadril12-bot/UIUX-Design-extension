import { describe, expect, it } from 'vitest';
import { collectStyleRules, walkRules } from './css-rules';

// A sheet like one served from another origin: reading cssRules throws.
function crossOriginSheet(): CSSStyleSheet {
  return {
    disabled: false,
    media: undefined,
    get cssRules(): CSSRuleList {
      throw new DOMException('Blocked a frame from accessing a cross-origin frame.', 'SecurityError');
    },
  } as unknown as CSSStyleSheet;
}

function readableSheet(rules: unknown[]): CSSStyleSheet {
  return { disabled: false, media: undefined, cssRules: rules } as unknown as CSSStyleSheet;
}

function docWith(sheets: CSSStyleSheet[]): Document {
  return { styleSheets: sheets, defaultView: null } as unknown as Document;
}

describe('cross-origin stylesheets', () => {
  it('does not throw when one sheet throws SecurityError and another is readable', () => {
    const ok = { type: 1, selectorText: '.ok', style: {} };
    // Cross-origin sheet first, so an unguarded read would abort before the readable sheet.
    const doc = docWith([crossOriginSheet(), readableSheet([ok])]);

    expect(() => collectStyleRules(doc)).not.toThrow();
  });

  it('still collects the rules of the readable sheet (positive control)', () => {
    const ok = { type: 1, selectorText: '.ok', style: {} };
    const doc = docWith([crossOriginSheet(), readableSheet([ok])]);

    expect(collectStyleRules(doc)).toEqual([ok]);
  });

  it('walkRules visits the readable sheet rule and skips the cross-origin sheet', () => {
    const ok = { type: 1, selectorText: '.ok', style: {} };
    const seen: unknown[] = [];
    const doc = docWith([crossOriginSheet(), readableSheet([ok])]);

    expect(() => walkRules(doc, (rule) => seen.push(rule))).not.toThrow();
    expect(seen).toEqual([ok]);
  });
});

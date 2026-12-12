// src/lib/google-fonts.test.ts
import { afterEach, describe, expect, it } from 'vitest';
import {
  familiesInEdits,
  findGoogleFont,
  FONT_LINK_ATTR,
  fontLinkFor,
  GOOGLE_TAG,
  genericForCategory,
  GOOGLE_FONTS,
  googleFontHref,
  searchGoogleFonts,
  syncFontLinks,
} from './google-fonts';

afterEach(() => {
  document.head.innerHTML = '';
});

const links = () =>
  Array.from(document.head.querySelectorAll<HTMLLinkElement>(`link[${FONT_LINK_ATTR}]`)).map((l) =>
    l.getAttribute(FONT_LINK_ATTR),
  );

describe('font list', () => {
  it('has 300 safe entries with weights', () => {
    expect(GOOGLE_FONTS).toHaveLength(300);
    for (const f of GOOGLE_FONTS) {
      expect(f.family).toMatch(/^[A-Za-z0-9 ]+$/);
      expect(f.weights.length).toBeGreaterThan(0);
    }
  });
  it('finds by name, any case', () => {
    expect(findGoogleFont('space grotesk')?.family).toBe('Space Grotesk');
    expect(findGoogleFont('Not A Font')).toBeNull();
  });
  it('searches prefix matches first', () => {
    const names = searchGoogleFonts('mono', 50).map((f) => f.family);
    expect(names.length).toBeGreaterThan(0);
    const firstContains = names.findIndex((n) => !n.toLowerCase().startsWith('mono'));
    const lastPrefix = names.map((n) => n.toLowerCase().startsWith('mono')).lastIndexOf(true);
    if (firstContains !== -1 && lastPrefix !== -1) expect(lastPrefix).toBeLessThan(firstContains);
    expect(searchGoogleFonts('', 5)).toHaveLength(5);
  });
  it('maps categories to generics', () => {
    expect(genericForCategory('Serif')).toBe('serif');
    expect(genericForCategory('Monospace')).toBe('monospace');
    expect(genericForCategory('Handwriting')).toBe('cursive');
    expect(genericForCategory('Display')).toBe('sans-serif');
  });
  it('builds a css2 href with the real weights', () => {
    expect(googleFontHref({ family: 'Space Grotesk', category: 'Sans Serif', weights: [300, 700] })).toBe(
      'https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@300;700&display=swap',
    );
  });
});

describe('syncFontLinks', () => {
  it('adds one link per wanted bundled family and removes unused ones', () => {
    syncFontLinks(document, ['Space Grotesk', 'space grotesk', 'Lora']);
    expect(links()).toEqual(['Space Grotesk', 'Lora']);
    const link = document.head.querySelector<HTMLLinkElement>(`link[${FONT_LINK_ATTR}="Lora"]`)!;
    expect(link.rel).toBe('stylesheet');
    expect(link.getAttribute('href')).toContain('https://fonts.googleapis.com/css2?family=Lora:wght@');
    syncFontLinks(document, ['Lora']);
    expect(links()).toEqual(['Lora']);
  });
  it('never creates a link for a name outside the bundled list', () => {
    syncFontLinks(document, ['Evil"><script>', 'Not A Font', 'Arial']);
    expect(links()).toEqual([]);
  });
  it('leaves the page’s own links alone', () => {
    document.head.innerHTML = '<link rel="stylesheet" href="https://example.com/site.css">';
    syncFontLinks(document, []);
    expect(document.head.querySelectorAll('link')).toHaveLength(1);
  });
});

describe('familiesInEdits', () => {
  it('reads the first family of font-family edits tagged as Google rows', () => {
    expect(
      familiesInEdits([
        { property: 'font-family', value: '"Space Grotesk", sans-serif', tag: GOOGLE_TAG },
        { property: 'font-size', value: '18px' },
        { property: 'font-family', value: '"Lora", serif', tag: GOOGLE_TAG },
      ]),
    ).toEqual(['Space Grotesk', 'Lora']);
  });
  it('ignores page and local fonts that share a Google name (I2)', () => {
    expect(
      familiesInEdits([
        { property: 'font-family', value: '"Roboto", sans-serif' },
        { property: 'font-family', value: '"Open Sans", sans-serif', tag: 'local' },
      ]),
    ).toEqual([]);
  });
});

describe('font link hardening', () => {
  it('sends no Referer to Google (M3)', () => {
    syncFontLinks(document, ['Lora']);
    const link = document.head.querySelector<HTMLLinkElement>(`link[${FONT_LINK_ATTR}]`)!;
    expect(link.getAttribute('referrerpolicy')).toBe('no-referrer');
  });
  it('does not trust or remove a page-planted link with our attribute (M4)', () => {
    document.head.innerHTML = `<link rel="stylesheet" ${FONT_LINK_ATTR}="Lora" href="https://evil.example/x.css">`;
    syncFontLinks(document, ['Lora']);
    expect(fontLinkFor(document, 'Lora')?.getAttribute('href')).toContain('https://fonts.googleapis.com/');
    expect(document.head.querySelector('link[href^="https://evil"]')).not.toBeNull();
    syncFontLinks(document, []);
    expect(fontLinkFor(document, 'Lora')).toBeNull();
    expect(document.head.querySelector('link[href^="https://evil"]')).not.toBeNull();
  });
  it('re-adds a wanted link that the page removed', () => {
    syncFontLinks(document, ['Lora']);
    document.head.innerHTML = '';
    syncFontLinks(document, ['Lora']);
    expect(fontLinkFor(document, 'Lora')?.isConnected).toBe(true);
  });
});

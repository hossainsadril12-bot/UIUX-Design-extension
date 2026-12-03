import { describe, expect, it } from 'vitest';
import {
  detectRenderedFont,
  extractUrls,
  findFontSource,
  isGenericFamily,
  parseFontFamilyList,
} from './typography';
import type { FontInputs } from './types';

const empty: FontInputs = { stylesheetHrefs: [], fontFaces: [], webFontFamilies: [] };

describe('parseFontFamilyList', () => {
  it('splits and unquotes', () => {
    expect(parseFontFamilyList('"Inter Variable", Inter, system-ui, sans-serif')).toEqual([
      'Inter Variable',
      'Inter',
      'system-ui',
      'sans-serif',
    ]);
    expect(parseFontFamilyList("'Helvetica Neue',Arial")).toEqual(['Helvetica Neue', 'Arial']);
    expect(parseFontFamilyList('"Comma, Font", serif')).toEqual(['Comma, Font', 'serif']);
    expect(parseFontFamilyList('')).toEqual([]);
  });
});

describe('isGenericFamily', () => {
  it('knows generic families', () => {
    expect(isGenericFamily('Sans-Serif')).toBe(true);
    expect(isGenericFamily('ui-monospace')).toBe(true);
    expect(isGenericFamily('Inter')).toBe(false);
  });
});

describe('detectRenderedFont', () => {
  it('returns the first available family', () => {
    expect(detectRenderedFont(['Inter', 'Arial', 'sans-serif'], (f) => f === 'Inter')).toEqual({
      rendered: 'Inter',
      isFallback: false,
    });
  });
  it('flags a fallback', () => {
    expect(detectRenderedFont(['Inter', 'Arial', 'sans-serif'], (f) => f === 'Arial')).toEqual({
      rendered: 'Arial',
      isFallback: true,
    });
  });
  it('falls back to a generic family', () => {
    expect(detectRenderedFont(['Inter', 'sans-serif'], () => false)).toEqual({
      rendered: 'sans-serif',
      isFallback: true,
    });
  });
  it('reports the browser default when nothing matches', () => {
    expect(detectRenderedFont(['Nope'], () => false)).toEqual({
      rendered: 'browser default',
      isFallback: true,
    });
  });
});

describe('extractUrls', () => {
  it('reads every url()', () => {
    expect(extractUrls('url("/a.woff2") format("woff2"), url(b.woff)')).toEqual(['/a.woff2', 'b.woff']);
  });
});

describe('findFontSource', () => {
  const google: FontInputs = {
    ...empty,
    stylesheetHrefs: [
      'https://fonts.googleapis.com/css2?family=Inter:wght@400;700&family=Roboto+Mono&display=swap',
    ],
    webFontFamilies: ['Inter', 'Roboto Mono'],
  };

  it('detects Google Fonts from the stylesheet link', () => {
    expect(findFontSource('Inter', google)).toEqual({
      kind: 'google',
      url: 'https://fonts.google.com/specimen/Inter',
    });
    expect(findFontSource('Roboto Mono', google)).toEqual({
      kind: 'google',
      url: 'https://fonts.google.com/specimen/Roboto+Mono',
    });
  });

  it('detects self-hosted fonts and resolves the url', () => {
    const inputs: FontInputs = {
      ...empty,
      fontFaces: [
        {
          family: '"Brand Sans"',
          src: 'url("../fonts/brand.woff2") format("woff2")',
          baseUrl: 'https://example.com/css/site.css',
        },
      ],
      webFontFamilies: ['Brand Sans'],
    };
    expect(findFontSource('Brand Sans', inputs)).toEqual({
      kind: 'self-hosted',
      url: 'https://example.com/fonts/brand.woff2',
    });
  });

  it('detects Adobe Fonts from a Typekit stylesheet', () => {
    const inputs: FontInputs = {
      ...empty,
      stylesheetHrefs: ['https://use.typekit.net/abc1234.css'],
      webFontFamilies: ['proxima-nova'],
    };
    expect(findFontSource('proxima-nova', inputs)).toEqual({
      kind: 'adobe',
      url: 'https://fonts.adobe.com/search?query=proxima-nova',
    });
  });

  it('reports system fonts', () => {
    expect(findFontSource('Arial', empty)).toEqual({ kind: 'system', url: null });
    expect(findFontSource('sans-serif', google)).toEqual({ kind: 'system', url: null });
  });

  it('reports an unreadable web font as self-hosted without a url', () => {
    expect(findFontSource('Mystery', { ...empty, webFontFamilies: ['Mystery'] })).toEqual({
      kind: 'self-hosted',
      url: null,
    });
  });
});

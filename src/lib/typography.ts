import type { FontInputs, FontSource } from './types';

const GENERIC = new Set([
  'serif',
  'sans-serif',
  'monospace',
  'cursive',
  'fantasy',
  'system-ui',
  'ui-serif',
  'ui-sans-serif',
  'ui-monospace',
  'ui-rounded',
  'math',
  'emoji',
  'fangsong',
]);

const unquote = (family: string): string => family.trim().replace(/^["']|["']$/g, '');

export function normalizeFamily(family: string): string {
  return unquote(family).toLowerCase();
}

export function isGenericFamily(family: string): boolean {
  return GENERIC.has(normalizeFamily(family));
}

export function parseFontFamilyList(value: string): string[] {
  const out: string[] = [];
  let current = '';
  let quote: string | null = null;
  for (const ch of value) {
    if (quote) {
      if (ch === quote) quote = null;
      else current += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === ',') {
      out.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  out.push(current);
  return out.map((f) => f.trim().replace(/\s+/g, ' ')).filter((f) => f !== '');
}

export function detectRenderedFont(
  families: string[],
  isAvailable: (family: string) => boolean,
): { rendered: string; isFallback: boolean } {
  for (const family of families) {
    if (isGenericFamily(family) || isAvailable(family)) {
      return { rendered: family, isFallback: family !== families[0] };
    }
  }
  return { rendered: 'browser default', isFallback: true };
}

export function extractUrls(src: string): string[] {
  return Array.from(src.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/g), (m) => m[2] ?? '');
}

function googleFamilies(hrefs: string[]): Set<string> {
  const names = new Set<string>();
  for (const href of hrefs) {
    let url: URL;
    try {
      url = new URL(href);
    } catch {
      continue;
    }
    if (url.hostname !== 'fonts.googleapis.com') continue;
    for (const param of url.searchParams.getAll('family')) {
      for (const part of param.split('|')) names.add(normalizeFamily(part.split(':')[0] ?? ''));
    }
  }
  return names;
}

const resolveUrl = (raw: string, base: string): URL | null => {
  try {
    return new URL(raw, base);
  } catch {
    return null;
  }
};

const GOOGLE_FONT_HOSTS = new Set(['fonts.gstatic.com', 'fonts.googleapis.com']);
const isGoogleHost = (host: string): boolean => GOOGLE_FONT_HOSTS.has(host);
const isAdobeHost = (host: string): boolean => host === 'typekit.net' || host.endsWith('.typekit.net');
const isHttp = (u: URL): boolean => u.protocol === 'http:' || u.protocol === 'https:';

const hrefHostIsAdobe = (href: string): boolean => {
  try {
    return isAdobeHost(new URL(href).hostname);
  } catch {
    return false;
  }
};

const adobeUrl = (family: string) =>
  `https://fonts.adobe.com/search?query=${encodeURIComponent(unquote(family))}`;

export function findFontSource(family: string, inputs: FontInputs): FontSource {
  if (isGenericFamily(family)) return { kind: 'system', url: null };
  const name = normalizeFamily(family);
  const faces = inputs.fontFaces.filter((f) => normalizeFamily(f.family) === name);
  const urls = faces.flatMap((f) => extractUrls(f.src).map((u) => resolveUrl(u, f.baseUrl)));

  if (googleFamilies(inputs.stylesheetHrefs).has(name) || urls.some((u) => u !== null && isGoogleHost(u.hostname))) {
    return {
      kind: 'google',
      url: `https://fonts.google.com/specimen/${unquote(family).replace(/ /g, '+')}`,
    };
  }
  if (urls.some((u) => u !== null && isAdobeHost(u.hostname))) return { kind: 'adobe', url: adobeUrl(family) };
  if (urls.length > 0) {
    const first = urls[0];
    return { kind: 'self-hosted', url: first && isHttp(first) ? first.href : null };
  }

  const isWebFont = inputs.webFontFamilies.some((f) => normalizeFamily(f) === name);
  if (!isWebFont) return { kind: 'system', url: null };
  if (inputs.stylesheetHrefs.some(hrefHostIsAdobe)) {
    return { kind: 'adobe', url: adobeUrl(family) };
  }
  return { kind: 'self-hosted', url: null };
}

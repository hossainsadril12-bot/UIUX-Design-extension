/** Attributes a capture keeps, in output order. Event handlers (on*) are never in this list. */
export const KEPT_ATTRIBUTES = ['alt', 'href', 'src', 'type', 'placeholder', 'role', 'aria-label', 'title'] as const;

const URL_ATTRIBUTES = new Set<string>(['href', 'src']);
const UNSAFE_SCHEMES = new Set(['javascript:', 'vbscript:']);

export const tagOf = (el: Element): string => el.localName;

/** Absolute URL, or null for an unparsable or script URL. */
export function absoluteUrl(raw: string, base: string): string | null {
  let url: URL;
  try {
    url = new URL(raw.trim(), base);
  } catch {
    return null;
  }
  return UNSAFE_SCHEMES.has(url.protocol) ? null : url.href;
}

export const collapseWhitespace = (text: string): string => text.replace(/\s+/g, ' ');

export function keptAttributes(el: Element, baseUrl: string): [string, string][] {
  const out: [string, string][] = [];
  for (const name of KEPT_ATTRIBUTES) {
    let raw = el.getAttribute(name);
    if (name === 'src' && el.localName === 'img') raw = (el as HTMLImageElement).currentSrc || raw;
    if (raw === null) continue;
    if (URL_ATTRIBUTES.has(name)) {
      const url = absoluteUrl(raw, baseUrl);
      if (url !== null) out.push([name, url]);
    } else {
      out.push([name, raw]);
    }
  }
  return out;
}

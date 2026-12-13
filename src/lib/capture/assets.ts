import { extractUrls } from '../typography';
import { absoluteUrl, collapseWhitespace } from './identity';
import { SVG_PAINT_PROPERTIES } from './properties';
import { round2 } from './round';
import type { CaptureDeps, ImageInfo, SvgNode } from './types';

const TEXT_NODE = 3;
const ELEMENT_NODE = 1;
const DROPPED_ATTRIBUTES = new Set(['class', 'style']);
const SKIPPED_SVG_TAGS = new Set(['script', 'style', 'foreignobject']);

export type SvgDeps = Pick<CaptureDeps, 'getStyle' | 'defaults' | 'baseUrl'>;

export function backgroundUrls(value: string, baseUrl: string): string[] {
  if (value === '' || value === 'none') return [];
  return extractUrls(value).flatMap((raw) => {
    const url = absoluteUrl(raw, baseUrl);
    return url === null ? [] : [url];
  });
}

export function imageInfo(img: HTMLImageElement, rect: { width: number; height: number }, baseUrl: string): ImageInfo {
  return {
    src: absoluteUrl(img.currentSrc || img.getAttribute('src') || '', baseUrl) ?? '',
    naturalWidth: img.naturalWidth,
    naturalHeight: img.naturalHeight,
    width: round2(rect.width),
    height: round2(rect.height),
  };
}

/**
 * The SVG as data. Class and style attributes are dropped (the page's CSS will not exist in the
 * output); instead each inner element gets its computed paint as presentation attributes.
 * Scripts, event handlers, foreignObject and javascript: links never enter the capture.
 */
export function svgTree(el: Element, deps: SvgDeps, isRoot = true): SvgNode {
  const attrs: [string, string][] = [];
  for (const attr of Array.from(el.attributes)) {
    const name = attr.name;
    if (DROPPED_ATTRIBUTES.has(name) || /^on/i.test(name)) continue;
    if (name === 'href' || name === 'xlink:href') {
      const value = attr.value.trim();
      if (value.startsWith('#')) {
        attrs.push([name, value]);
      } else {
        const url = absoluteUrl(value, deps.baseUrl);
        if (url !== null) attrs.push([name, url]);
      }
      continue;
    }
    attrs.push([name, attr.value]);
  }
  if (!isRoot) {
    const style = deps.getStyle(el);
    const defaults = deps.defaults(el.localName, true);
    for (const property of SVG_PAINT_PROPERTIES) {
      if (el.hasAttribute(property)) continue;
      const value = style.getPropertyValue(property).trim();
      if (value !== '' && value !== defaults.getPropertyValue(property).trim()) attrs.push([property, value]);
    }
  }
  const children: (SvgNode | string)[] = [];
  for (const child of Array.from(el.childNodes)) {
    if (child.nodeType === TEXT_NODE) {
      const text = collapseWhitespace(child.textContent ?? '');
      if (text.trim() !== '') children.push(text.trim());
    } else if (child.nodeType === ELEMENT_NODE && !SKIPPED_SVG_TAGS.has((child as Element).localName.toLowerCase())) {
      children.push(svgTree(child as Element, deps, false));
    }
  }
  return { tag: el.localName, attrs, children };
}

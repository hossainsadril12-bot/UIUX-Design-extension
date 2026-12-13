import { extractUrls } from '../typography';
import { absoluteUrl, collapseWhitespace } from './identity';
import { SVG_PAINT_PROPERTIES } from './properties';
import { round2 } from './round';
import type { CaptureDeps, ImageInfo, SvgNode } from './types';

const TEXT_NODE = 3;
const ELEMENT_NODE = 1;
const SVG_NS = 'http://www.w3.org/2000/svg';
const DROPPED_ATTRIBUTES = new Set(['class', 'style', 'srcdoc']);
/** Attributes whose value is a URL. Matched on the part after any "prefix:" and in lower case. */
const URL_ATTRIBUTES = new Set(['href', 'src', 'action', 'formaction', 'data']);
/** Animation elements that can set a link target. */
const ANIMATION_TAGS = new Set(['animate', 'set', 'animatemotion', 'animatetransform']);
/** How deep an SVG is copied. Deeper content is cut off. */
export const SVG_MAX_DEPTH = 64;

/** SVG elements that are kept (lower case). Anything else, including HTML-only names, is dropped with its subtree. */
const SVG_TAGS = new Set([
  'svg', 'g', 'defs', 'symbol', 'use', 'switch', 'view', 'a',
  'path', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'rect', 'image',
  'text', 'tspan', 'textpath', 'title', 'desc', 'metadata',
  'lineargradient', 'radialgradient', 'stop', 'pattern', 'mask', 'clippath', 'marker', 'filter',
  'feblend', 'fecolormatrix', 'fecomponenttransfer', 'fecomposite', 'feconvolvematrix', 'fediffuselighting',
  'fedisplacementmap', 'fedistantlight', 'fedropshadow', 'feflood', 'fefunca', 'fefuncb', 'fefuncg', 'fefuncr',
  'fegaussianblur', 'feimage', 'femerge', 'femergenode', 'femorphology', 'feoffset', 'fepointlight',
  'fespecularlighting', 'fespotlight', 'fetile', 'feturbulence',
  'animate', 'set', 'animatemotion', 'animatetransform', 'mpath',
]);
const TEXT_ONLY_TAGS = new Set(['title', 'desc', 'metadata']);

const isAnimationToLink = (el: Element): boolean => {
  if (!ANIMATION_TAGS.has(el.localName.toLowerCase())) return false;
  const named = Array.from(el.attributes).find((a) => a.name.toLowerCase() === 'attributename');
  const target = (named?.value ?? '').trim().toLowerCase();
  return target === 'href' || target.endsWith(':href');
};

/** True for an SVG-namespace element on the allowlist that is not an animation of a link target. */
export function isKeptSvgElement(el: Element): boolean {
  return el.namespaceURI === SVG_NS && SVG_TAGS.has(el.localName.toLowerCase()) && !isAnimationToLink(el);
}

/** Kept SVG elements below root (root not counted), within the depth bound. Counting stops past limit. */
export function countSvgDescendants(root: Element, limit: number): number {
  let count = 0;
  const stack: { el: Element; depth: number }[] = [{ el: root, depth: 0 }];
  while (stack.length > 0 && count <= limit) {
    const item = stack.pop();
    if (!item || item.depth >= SVG_MAX_DEPTH || TEXT_ONLY_TAGS.has(item.el.localName.toLowerCase())) continue;
    for (const child of Array.from(item.el.children)) {
      if (!isKeptSvgElement(child)) continue;
      count += 1;
      stack.push({ el: child, depth: item.depth + 1 });
    }
  }
  return count;
}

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
export function svgTree(el: Element, deps: SvgDeps, isRoot = true, depth = 0): SvgNode {
  const attrs: [string, string][] = [];
  for (const attr of Array.from(el.attributes)) {
    const name = attr.name;
    // The HTML parser lower-cases names, so every check is made on the lower-case name.
    const lower = name.toLowerCase();
    if (DROPPED_ATTRIBUTES.has(lower) || lower.startsWith('on')) continue;
    if (URL_ATTRIBUTES.has(lower.slice(lower.lastIndexOf(':') + 1))) {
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
  const textOnly = TEXT_ONLY_TAGS.has(el.localName.toLowerCase());
  for (const child of Array.from(el.childNodes)) {
    if (child.nodeType === TEXT_NODE) {
      const text = collapseWhitespace(child.textContent ?? '');
      if (text.trim() !== '') children.push(text.trim());
    } else if (child.nodeType === ELEMENT_NODE && !textOnly && depth < SVG_MAX_DEPTH && isKeptSvgElement(child as Element)) {
      children.push(svgTree(child as Element, deps, false, depth + 1));
    }
  }
  return { tag: el.localName, attrs, children };
}

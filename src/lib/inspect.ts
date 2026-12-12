import { getBoxModel, getLayoutInfo } from './box-model';
import { extractColorTokens, formatColor, parseCssColor } from './color';
import { evaluateContrast, isLargeText, resolveBackground } from './contrast';
import { collectStyleRules } from './css-rules';
import { findColorVariable } from './css-vars';
import { elementLabel, getBreadcrumb, hasDirectText, hasVisibleText } from './element-tree';
import { collectFontInputs, createFontAvailability } from './font-dom';
import { detectRenderedFont, findFontSource, parseFontFamilyList } from './typography';
import type {
  ColorEntry,
  ColorRole,
  FontInputs,
  InspectData,
  RGBA,
  StyleLike,
  TypographyInfo,
} from './types';
import { readRootFontSize } from './units';

export interface InspectDeps {
  getStyle: (el: Element) => StyleLike;
  rules: CSSStyleRule[];
  fontInputs: FontInputs;
  isFontAvailable: (family: string) => boolean;
  rootFontSize: number;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const SIDES = ['top', 'right', 'bottom', 'left'] as const;
const BLACK: RGBA = { r: 0, g: 0, b: 0, a: 1 };

export function createInspectDeps(doc: Document = document): InspectDeps {
  const view = doc.defaultView ?? window;
  return {
    getStyle: (el) => view.getComputedStyle(el),
    rules: collectStyleRules(doc),
    fontInputs: collectFontInputs(doc),
    isFontAvailable: createFontAvailability(doc),
    rootFontSize: readRootFontSize(doc),
  };
}

function makeEntry(
  role: ColorRole,
  property: string,
  raw: string,
  el: Element,
  deps: InspectDeps,
): ColorEntry | null {
  const rgba = parseCssColor(raw || 'transparent');
  if (!rgba || rgba.a === 0) return null;
  return {
    role,
    property,
    rgba,
    formats: formatColor(rgba),
    variable: findColorVariable(el, property, deps.rules),
  };
}

const px = (value: string): number => parseFloat(value) || 0;

export function collectColors(el: Element, style: StyleLike, deps: InspectDeps): ColorEntry[] {
  const get = (p: string) => style.getPropertyValue(p);
  const entries: (ColorEntry | null)[] = [];

  // Any visible text, own or in descendants: a text colour set here is inherited by the children.
  if (hasVisibleText(el)) entries.push(makeEntry('text', 'color', get('color'), el, deps));
  entries.push(makeEntry('background', 'background-color', get('background-color'), el, deps));
  for (const side of SIDES) {
    if (px(get(`border-${side}-width`)) > 0) {
      entries.push(makeEntry('border', `border-${side}-color`, get(`border-${side}-color`), el, deps));
    }
  }
  const outlineStyle = get('outline-style');
  if (outlineStyle && outlineStyle !== 'none' && px(get('outline-width')) > 0) {
    entries.push(makeEntry('outline', 'outline-color', get('outline-color'), el, deps));
  }
  for (const property of ['box-shadow', 'text-shadow']) {
    for (const token of extractColorTokens(get(property))) {
      entries.push(makeEntry('shadow', property, token, el, deps));
    }
  }
  for (const token of extractColorTokens(get('background-image'))) {
    entries.push(makeEntry('gradient', 'background-image', token, el, deps));
  }
  if (el.namespaceURI === SVG_NS) {
    entries.push(makeEntry('fill', 'fill', get('fill'), el, deps));
    entries.push(makeEntry('stroke', 'stroke', get('stroke'), el, deps));
  }

  const seen = new Set<string>();
  return entries.filter((entry): entry is ColorEntry => {
    if (!entry) return false;
    const key = `${entry.role}:${entry.formats.hex}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function backgroundLayers(
  el: Element,
  getStyle: InspectDeps['getStyle'],
): { layers: RGBA[]; approximate: boolean } {
  const layers: RGBA[] = [];
  let approximate = false;
  let current: Element | null = el;
  while (current) {
    const style = getStyle(current);
    const image = style.getPropertyValue('background-image');
    if (image && image !== 'none') approximate = true;
    const bg = parseCssColor(style.getPropertyValue('background-color') || 'transparent');
    if (bg && bg.a > 0) {
      layers.push(bg);
      if (bg.a >= 1) break;
    }
    current = current.parentElement;
  }
  return { layers, approximate };
}

function readTypography(el: Element, style: StyleLike, deps: InspectDeps): TypographyInfo {
  const get = (p: string) => style.getPropertyValue(p);
  const declaredFamilies = parseFontFamilyList(get('font-family'));
  const { rendered, isFallback } = detectRenderedFont(declaredFamilies, deps.isFontAvailable);
  const fontSize = px(get('font-size'));
  const fontWeight = parseInt(get('font-weight'), 10) || 400;
  const lineHeightRaw = get('line-height');
  const letterSpacingRaw = get('letter-spacing');
  const lineHeight = parseFloat(lineHeightRaw);
  const letterSpacing = parseFloat(letterSpacingRaw);
  const color = parseCssColor(get('color') || 'transparent') ?? BLACK;
  const { layers, approximate } = backgroundLayers(el, deps.getStyle);

  return {
    declaredFamilies,
    renderedFamily: rendered,
    isFallback,
    fontSize,
    fontWeight,
    lineHeight: lineHeightRaw === 'normal' || !Number.isFinite(lineHeight) ? null : lineHeight,
    letterSpacing:
      letterSpacingRaw === 'normal' || !Number.isFinite(letterSpacing) ? null : letterSpacing,
    textTransform: get('text-transform') || 'none',
    color: formatColor(color),
    colorVariable: findColorVariable(el, 'color', deps.rules),
    source: findFontSource(rendered, deps.fontInputs),
    contrast: evaluateContrast(
      color,
      resolveBackground(layers),
      isLargeText(fontSize, fontWeight),
      approximate,
    ),
  };
}

export function inspectElement(el: Element, deps: InspectDeps): InspectData {
  const style = deps.getStyle(el);
  const rect = el.getBoundingClientRect();
  return {
    element: el,
    tag: el.tagName.toLowerCase(),
    label: elementLabel(el),
    crumbs: getBreadcrumb(el),
    box: getBoxModel(style, rect),
    layout: getLayoutInfo(style),
    colors: collectColors(el, style, deps),
    typography: hasDirectText(el) ? readTypography(el, style, deps) : null,
    rootFontSize: deps.rootFontSize,
  };
}

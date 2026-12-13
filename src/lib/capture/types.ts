import type { StyleLike } from '../types';

/** CSS declarations, property name to value, in a fixed property order. */
export type Declarations = Record<string, string>;

export type PseudoKind = 'before' | 'after';
export type StateName = 'hover' | 'focus' | 'focus-visible' | 'active';
export const STATE_NAMES: readonly StateName[] = ['hover', 'focus', 'focus-visible', 'active'];

/** CSS px, rounded to 2 decimals. x and y are relative to the capture root (or section root). */
export interface Geometry {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PseudoCapture {
  kind: PseudoKind;
  /** The computed `content` value, quotes included (for example `"★"`). */
  content: string;
  styles: Declarations;
}

/** An inline SVG copied from the DOM as data. It is never parsed from text and never rendered by the extension. */
export interface SvgNode {
  tag: string;
  attrs: [string, string][];
  children: (SvgNode | string)[];
}

export interface ImageInfo {
  src: string;
  naturalWidth: number;
  naturalHeight: number;
  width: number;
  height: number;
}

/** element: normal element. svg: inline <svg>, kept whole. img: image. placeholder: canvas, video or iframe. */
export type NodeKind = 'element' | 'svg' | 'img' | 'placeholder';

export type CaptureChild = { type: 'text'; text: string } | { type: 'element'; node: CaptureNode };

export interface CaptureNode {
  tag: string;
  kind: NodeKind;
  /** Kept attributes in KEPT_ATTRIBUTES order; URLs absolute. */
  attrs: [string, string][];
  /** Direct text, whitespace collapsed and trimmed. */
  text: string;
  /** Computed display starts with "inline" (decides whether whitespace around it renders). */
  inline: boolean;
  styles: Declarations;
  pseudo: PseudoCapture[];
  states: Partial<Record<StateName, Declarations>>;
  geometry: Geometry;
  svg: SvgNode | null;
  image: ImageInfo | null;
  backgroundUrls: string[];
  /** Rendered family and weight, only for elements with direct text. */
  font: { family: string; weight: string } | null;
  children: CaptureChild[];
  /** Style class name, set by assignStyleClasses. '' = nothing kept. */
  className: string;
}

/** One selector of a stylesheet rule that uses a state pseudo-class. */
export interface StateRule {
  state: StateName;
  /** The selector with the state pseudo-classes removed. */
  base: string;
  declarations: Declarations;
}

/** Browser-default computed style for a tag (svg = SVG namespace). */
export type DefaultStyles = (tag: string, svg: boolean) => StyleLike;

export type FontSourceLabel = 'google' | 'local' | 'other';

export interface CaptureMeta {
  origin: string;
  viewportWidth: number;
  pageWidth: number;
  pageHeight: number;
  /** HEX. */
  pageBackground: string;
}

/** Everything the capture reads from the page. Tests pass fakes; `openCaptureSession` builds the real one. */
export interface CaptureDeps {
  getStyle: (el: Element, pseudo?: '::before' | '::after') => StyleLike;
  getRect: (el: Element) => { x: number; y: number; width: number; height: number };
  defaults: DefaultStyles;
  stateRules: readonly StateRule[];
  hasDeclaredSize: (el: Element) => { width: boolean; height: boolean };
  /** The extension's own UI (and anything else the capture must not see). */
  isExcluded: (el: Element) => boolean;
  variableFor: (el: Element, property: string) => string | null;
  fontSource: (family: string) => FontSourceLabel;
  /** First family of a font-family stack that really renders. */
  renderedFamily: (stack: string) => string;
  baseUrl: string;
  blockedSheets: readonly string[];
  meta: CaptureMeta;
}

export interface CapturePart {
  name: string;
  root: CaptureNode;
  count: number;
}

export interface StyleClass {
  name: string;
  styles: Declarations;
  pseudo: PseudoCapture[];
  states: Partial<Record<StateName, Declarations>>;
  /** Index of the part that uses the class first. */
  part: number;
  uses: number;
}

export interface ColorToken {
  hex: string;
  oklch: string;
  variable: string | null;
  uses: number;
}

export interface FontToken {
  family: string;
  weights: string[];
  source: FontSourceLabel;
  googleHref: string | null;
  uses: number;
}

export interface DesignTokens {
  colors: ColorToken[];
  fonts: FontToken[];
  spacing: string[];
  radii: string[];
  shadows: string[];
}

export interface Capture {
  scope: 'element' | 'page';
  /** Root tag for an element capture; 'page' for a whole-page capture. */
  rootTag: string;
  meta: CaptureMeta;
  parts: CapturePart[];
  classes: StyleClass[];
  tokens: DesignTokens;
  blockedSheets: string[];
  count: number;
}

export type CaptureResult = { ok: true; capture: Capture } | { ok: false; reason: 'too-large'; count: number };

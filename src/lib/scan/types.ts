import type { RGBA } from '../types';

export type ColorRole = 'text' | 'background' | 'border' | 'shadow';

export interface ColorUse {
  role: ColorRole;
  color: RGBA;
}

/** A text style: rendered family, size, weight, line-height and letter-spacing (colour excluded). */
export interface TextStyle {
  family: string;
  /** px, rounded to 0.5 */
  size: number;
  weight: number;
  /** px rounded to 0.5, or 'normal' */
  lineHeight: number | 'normal';
  /** px rounded to 0.5 (may be negative), or 'normal' */
  letterSpacing: number | 'normal';
}

export interface ElementValues {
  /** One entry per colour per role (deduplicated within the element). */
  colors: ColorUse[];
  /** Present only for elements with a direct, non-whitespace text node. */
  text: (TextStyle & { tag: string }) | null;
  /** Spacing values in px (> 0, rounded to 0.5), one per side or gap. */
  spacing: number[];
  /** Corner radii: '8px' style for px (rounded to 0.5), '50%' style for percentages. */
  radius: string[];
}

export interface ScanEntry {
  element: Element;
  values: ElementValues;
}

export interface StyleLike {
  getPropertyValue(property: string): string;
}

export interface ScanDeps {
  style(el: Element): StyleLike;
  size(el: Element): { width: number; height: number };
  /** Rendered family for a font-family stack (cached by the implementation). */
  renderedFamily(stack: string): string;
  /** Elements whose subtree is never scanned (the extension's own shadow host). */
  skip(el: Element): boolean;
}

export interface ScanProgress {
  done: number;
  total: number;
}

export interface ScanResult {
  entries: ScanEntry[];
  /** Elements walked (including ones that added nothing). */
  done: number;
  total: number;
  cancelled: boolean;
  /** Date.now() when the scan ended. */
  finishedAt: number;
}

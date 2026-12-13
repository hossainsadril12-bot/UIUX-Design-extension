/** r, g, b are integers 0–255. a is 0–1. */
export interface RGBA {
  r: number;
  g: number;
  b: number;
  a: number;
}

export interface ColorFormats {
  hex: string;
  rgb: string;
  hsl: string;
  oklch: string;
}

export interface Edges {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface RectLike {
  top: number;
  left: number;
  width: number;
  height: number;
}

/** Corner radii in CSS px (the horizontal radius of an elliptical corner). */
export interface Corners {
  topLeft: number;
  topRight: number;
  bottomRight: number;
  bottomLeft: number;
}

/** width/height are the border-box size in CSS px. */
export interface BoxModel {
  width: number;
  height: number;
  margin: Edges;
  border: Edges;
  padding: Edges;
  radius: Corners;
}

export type LayoutKind = 'flex' | 'grid' | 'other';

export interface LayoutInfo {
  display: string;
  kind: LayoutKind;
  /** "flex row", "flex column", "grid", or the display value ("block", "inline", …). */
  label: string;
  /** CSS px; 0 for "normal". */
  rowGap: number;
  columnGap: number;
}

export interface BoxRects {
  margin: RectLike;
  border: RectLike;
  padding: RectLike;
  content: RectLike;
}

/** The part of CSSStyleDeclaration this project reads. */
export interface StyleLike {
  getPropertyValue(property: string): string;
}

export type ColorRole =
  | 'text'
  | 'background'
  | 'border'
  | 'outline'
  | 'shadow'
  | 'gradient'
  | 'fill'
  | 'stroke';

export interface ColorEntry {
  role: ColorRole;
  property: string;
  rgba: RGBA;
  formats: ColorFormats;
  /** e.g. "--brand", or null when no variable was found. */
  variable: string | null;
}

export interface Crumb {
  element: Element;
  label: string;
}

export type FontSourceKind = 'google' | 'adobe' | 'self-hosted' | 'system';

export interface FontSource {
  kind: FontSourceKind;
  url: string | null;
}

export interface FontFaceInput {
  family: string;
  src: string;
  /** URL that relative src urls resolve against. */
  baseUrl: string;
}

export interface FontInputs {
  stylesheetHrefs: string[];
  fontFaces: FontFaceInput[];
  /** Families registered in document.fonts (includes cross-origin faces). */
  webFontFamilies: string[];
}

export interface ContrastResult {
  /** Rounded to 2 decimals. */
  ratio: number;
  aa: boolean;
  aaa: boolean;
  largeText: boolean;
  /** True when a background image or gradient sits behind the text. */
  approximate: boolean;
  /**
   * True when the ratio is the lowest point of a gradient behind the text and no image is
   * there too. The UI shows this note instead of the image note.
   */
  gradient: boolean;
}

export interface TypographyInfo {
  declaredFamilies: string[];
  renderedFamily: string;
  isFallback: boolean;
  fontSize: number;
  fontWeight: number;
  /** null = "normal". */
  lineHeight: number | null;
  /** null = "normal". */
  letterSpacing: number | null;
  textTransform: string;
  color: ColorFormats;
  colorVariable: string | null;
  source: FontSource;
  contrast: ContrastResult;
}

export interface InspectData {
  element: Element;
  tag: string;
  label: string;
  crumbs: Crumb[];
  box: BoxModel;
  layout: LayoutInfo;
  colors: ColorEntry[];
  typography: TypographyInfo | null;
  rootFontSize: number;
}

import { extractColorTokens, parseCssColor } from './color';
import { compositeOver, evaluateContrast, relativeLuminance } from './contrast';
import type { ContrastResult, RGBA } from './types';

/** One painted background layer of an element. */
export type Paint =
  | { kind: 'solid'; color: RGBA }
  | { kind: 'gradient'; stops: RGBA[] }
  /** A url() image, image-set(), or a gradient whose colours cannot be read. */
  | { kind: 'image' };

const WHITE: RGBA = { r: 255, g: 255, b: 255, a: 1 };
/** Samples per pair of neighbouring stops; sRGB interpolation can dip between stops. */
const STEPS = 16;
const MAX_CANDIDATES = 128;

/** Splits a background-image value at its top-level commas. */
export function splitLayers(value: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < value.length; i++) {
    const ch = value[i];
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    else if (ch === ',' && depth === 0) {
      out.push(value.slice(start, i).trim());
      start = i + 1;
    }
  }
  out.push(value.slice(start).trim());
  return out.filter((layer) => layer && layer !== 'none');
}

/** An element's background paints, top first: image layers in listed order, then its colour. */
export function backgroundPaints(image: string, color: string, textColor: RGBA): Paint[] {
  const paints: Paint[] = [];
  for (const layer of splitLayers(image || 'none')) {
    if (!/gradient\(/i.test(layer)) {
      paints.push({ kind: 'image' });
      continue;
    }
    const tokens = extractColorTokens(layer);
    const stops = tokens.map((token) => parseCssColor(token));
    if (/currentcolor/i.test(layer)) stops.push(textColor);
    const readable = stops.filter((c): c is RGBA => c !== null);
    const allRead = readable.length > 0 && readable.length === stops.length;
    paints.push(allRead ? { kind: 'gradient', stops: readable } : { kind: 'image' });
  }
  const bg = parseCssColor(color || 'transparent');
  if (bg && bg.a > 0) paints.push({ kind: 'solid', color: bg });
  return paints;
}

/** True when nothing below this paint shows through. Images are unknown, so they never stop the walk. */
export function isOpaque(paint: Paint): boolean {
  if (paint.kind === 'solid') return paint.color.a >= 1;
  if (paint.kind === 'gradient') return paint.stops.every((c) => c.a >= 1);
  return false;
}

/** Gradient colours between two stops, interpolated in sRGB with premultiplied alpha like browsers do. */
function sampleGradient(stops: RGBA[]): RGBA[] {
  if (stops.length === 1) return stops;
  const out: RGBA[] = [];
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i]!;
    const b = stops[i + 1]!;
    for (let step = 0; step <= STEPS; step++) {
      const t = step / STEPS;
      const alpha = a.a + (b.a - a.a) * t;
      const mix = (x: number, y: number) =>
        alpha === 0 ? 0 : Math.round((x * a.a * (1 - t) + y * b.a * t) / alpha);
      out.push({ r: mix(a.r, b.r), g: mix(a.g, b.g), b: mix(a.b, b.b), a: alpha });
    }
  }
  return out;
}

/** Keeps the darkest, the lightest and evenly spaced colours between them. */
function thin(colors: RGBA[]): RGBA[] {
  if (colors.length <= MAX_CANDIDATES) return colors;
  const sorted = [...colors].sort((x, y) => relativeLuminance(x) - relativeLuminance(y));
  const out: RGBA[] = [];
  for (let i = 0; i < MAX_CANDIDATES; i++) {
    out.push(sorted[Math.round((i * (sorted.length - 1)) / (MAX_CANDIDATES - 1))]!);
  }
  return out;
}

/**
 * Contrast of text over its backdrop (paints top first, ending at the first opaque one).
 * With a gradient, it is the lowest ratio anywhere in the gradient: 1:1 when the text colour
 * lies inside the gradient's range.
 */
export function backdropContrast(fg: RGBA, paints: Paint[], largeText: boolean): ContrastResult {
  const hasImage = paints.some((p) => p.kind === 'image');
  const hasGradient = paints.some((p) => p.kind === 'gradient');
  const approximate = hasImage || hasGradient;
  const gradient = hasGradient && !hasImage;
  let candidates: RGBA[] = [WHITE];
  for (const paint of [...paints].reverse()) {
    if (paint.kind === 'solid') {
      candidates = candidates.map((c) => compositeOver(paint.color, c));
    } else if (paint.kind === 'gradient') {
      const samples = sampleGradient(paint.stops);
      candidates = thin(samples.flatMap((s) => candidates.map((c) => compositeOver(s, c))));
    }
  }
  if (hasGradient && fg.a >= 1) {
    const lums = candidates.map(relativeLuminance);
    const lum = relativeLuminance(fg);
    if (lum >= Math.min(...lums) && lum <= Math.max(...lums)) {
      return evaluateContrast(fg, fg, largeText, approximate, gradient);
    }
  }
  return candidates
    .map((c) => evaluateContrast(fg, c, largeText, approximate, gradient))
    .reduce((worst, r) => (r.ratio < worst.ratio ? r : worst));
}

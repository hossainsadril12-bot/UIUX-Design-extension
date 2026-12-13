import { parseCssColor } from './color';
import { compositeOver, evaluateContrast, relativeLuminance } from './contrast';
import type { ContrastResult, RGBA } from './types';

/** One painted background layer of an element. */
export type Paint =
  | { kind: 'solid'; color: RGBA }
  /** hard[i] is true when stops i and i + 1 share a position, so nothing is blended between them. */
  | { kind: 'gradient'; stops: RGBA[]; hard: boolean[] }
  /** A url() image, image-set(), or a gradient that is unreadable or too heavy to model. */
  | { kind: 'image' };

const WHITE: RGBA = { r: 255, g: 255, b: 255, a: 1 };
/** Samples per pair of neighbouring stops; sRGB interpolation can dip between stops. */
const STEPS = 16;
/**
 * Backdrop colours kept between layers. Thinning keeps the darkest, the lightest and one colour
 * per luminance bucket; with several see-through layers this is an estimate, which is why more
 * than one gradient makes the result "approximate" rather than "lowest point of gradient".
 */
const MAX_CANDIDATES = 64;
/** Limits that keep the work small on pattern-heavy pages; past them a gradient counts as an image. */
const MAX_STOPS = 32;
const MAX_GRADIENTS = 4;

/** A colour at the start of a gradient argument. */
const LEADING_COLOR =
  /^(?:currentcolor|transparent|#[0-9a-f]{3,8}\b|(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\([^()]*\))/i;

/** Splits a CSS value at its top-level commas, ignoring commas inside brackets or quotes. */
function splitTopLevel(value: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let start = 0;
  for (let i = 0; i < value.length; i++) {
    const ch = value[i];
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(') depth++;
    else if (ch === ')') depth--;
    else if (ch === ',' && depth === 0) {
      out.push(value.slice(start, i).trim());
      start = i + 1;
    }
  }
  out.push(value.slice(start).trim());
  return out;
}

/** Splits a background-image value into its layers, top first. */
export function splitLayers(value: string): string[] {
  return splitTopLevel(value).filter((layer) => layer && layer !== 'none');
}

/** Reads a gradient's colour stops in order, with hard stops marked; null when it cannot. */
function readGradient(layer: string, textColor: RGBA): Paint | null {
  const inner = layer.slice(layer.indexOf('(') + 1, layer.lastIndexOf(')'));
  type Pos = { value: number; unit: string } | null;
  const stops: { color: RGBA; pos: Pos }[] = [];
  for (const arg of splitTopLevel(inner)) {
    // Colours the parser cannot resolve, and non-sRGB interpolation (`in hsl longer hue`), whose
    // hue path can pass far outside the stops: leave these to the approximate image path.
    if (/color-mix\(|light-dark\(/i.test(arg) || /(^|\s)in\s/i.test(arg)) return null;
    const match = arg.trim().match(LEADING_COLOR);
    if (!match) continue; // a direction, shape or colour hint
    const color = /^currentcolor$/i.test(match[0]) ? textColor : parseCssColor(match[0]);
    if (!color) return null;
    const rest = arg.trim().slice(match[0].length);
    const positions: Pos[] = /calc\(/i.test(rest)
      ? [null]
      : [...rest.matchAll(/(-?\d*\.?\d+)(%|px|deg|turn|rad|grad|r?em)(?![a-z])/gi)]
          .map((m) => ({ value: Number(m[1]), unit: m[2]!.toLowerCase() }))
          .slice(0, 2);
    if (positions.length === 0) stops.push({ color, pos: null });
    for (const pos of positions) stops.push({ color, pos });
  }
  if (stops.length === 0 || stops.length > MAX_STOPS) return null;
  // Two stops at the same position (or going back) make a hard edge; positions in different
  // units cannot be compared, so those pairs are blended.
  const hard = stops.slice(1).map((stop, i) => {
    const prev = stops[i]!.pos;
    return stop.pos !== null && prev !== null && stop.pos.unit === prev.unit && stop.pos.value <= prev.value;
  });
  return { kind: 'gradient', stops: stops.map((s) => s.color), hard };
}

/** An element's background paints, top first: image layers in listed order, then its colour. */
export function backgroundPaints(image: string, color: string, textColor: RGBA): Paint[] {
  const paints: Paint[] = [];
  for (const layer of splitLayers(image || 'none')) {
    const gradient = /gradient\(/i.test(layer) ? readGradient(layer, textColor) : null;
    paints.push(gradient ?? { kind: 'image' });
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

/**
 * The gradient's colours as runs that the browser blends continuously, interpolated in sRGB with
 * premultiplied alpha like browsers do. A hard stop starts a new run.
 */
function sampleRuns(stops: RGBA[], hard: boolean[]): RGBA[][] {
  if (stops.length === 1) return [stops];
  const runs: RGBA[][] = [];
  let run: RGBA[] = [stops[0]!];
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i]!;
    const b = stops[i + 1]!;
    if (hard[i]) {
      runs.push(run);
      run = [b];
      continue;
    }
    for (let step = 1; step <= STEPS; step++) {
      const t = step / STEPS;
      const alpha = a.a + (b.a - a.a) * t;
      const mix = (x: number, y: number) =>
        alpha === 0 ? 0 : Math.round((x * a.a * (1 - t) + y * b.a * t) / alpha);
      run.push({ r: mix(a.r, b.r), g: mix(a.g, b.g), b: mix(a.b, b.b), a: alpha });
    }
  }
  runs.push(run);
  return runs;
}

/** Luminance of the text over a backdrop colour minus the backdrop's; a sign change means 1:1. */
function lumGap(fg: RGBA, bg: RGBA): number {
  const solidBg = compositeOver(bg, WHITE);
  return relativeLuminance(compositeOver(fg, solidBg)) - relativeLuminance(solidBg);
}

/** Keeps the darkest, the lightest and one colour per luminance bucket, in linear time. */
function thin(colors: RGBA[]): RGBA[] {
  if (colors.length <= MAX_CANDIDATES) return colors;
  const lums = colors.map(relativeLuminance);
  let lo = 0;
  let hi = 0;
  lums.forEach((l, i) => {
    if (l < lums[lo]!) lo = i;
    if (l > lums[hi]!) hi = i;
  });
  const min = lums[lo]!;
  const span = lums[hi]! - min || 1;
  const buckets: (RGBA | undefined)[] = new Array(MAX_CANDIDATES - 2);
  colors.forEach((c, i) => {
    const b = Math.min(buckets.length - 1, Math.floor(((lums[i]! - min) / span) * buckets.length));
    buckets[b] ??= c;
  });
  return [colors[lo]!, colors[hi]!, ...buckets.filter((c): c is RGBA => c !== undefined)];
}

/**
 * Contrast of text over its backdrop (paints top first, ending at the first opaque one).
 * With a gradient, it is the lowest ratio anywhere in the gradient: 1:1 when the text colour
 * lies inside the gradient's range.
 */
export function backdropContrast(fg: RGBA, input: Paint[], largeText: boolean): ContrastResult {
  // Past MAX_GRADIENTS, further gradients count as images: the result is then approximate.
  let gradients = 0;
  const paints = input.map((p): Paint =>
    p.kind === 'gradient' && ++gradients > MAX_GRADIENTS ? { kind: 'image' } : p,
  );
  const hasImage = paints.some((p) => p.kind === 'image');
  const approximate = hasImage || gradients > 0;
  const gradient = gradients === 1 && !hasImage;
  const evaluate = (bg: RGBA) => evaluateContrast(fg, bg, largeText, approximate, gradient);
  const worst = (results: ContrastResult[]) => results.reduce((w, r) => (r.ratio < w.ratio ? r : w));

  // Composite the paints below `index` into candidates (images are skipped).
  const below = (index: number): RGBA[] => {
    let candidates: RGBA[] = [WHITE];
    for (const paint of paints.slice(index).reverse()) {
      if (paint.kind === 'solid') {
        candidates = candidates.map((c) => compositeOver(paint.color, c));
      } else if (paint.kind === 'gradient') {
        const samples = thin(sampleRuns(paint.stops, paint.hard).flat());
        candidates = thin(samples.flatMap((s) => candidates.map((c) => compositeOver(s, c))));
      }
    }
    return candidates;
  };

  const at = paints.findIndex((p) => p.kind === 'gradient');
  const only = at >= 0 && gradients === 1 ? paints[at] : undefined;
  if (only?.kind === 'gradient') {
    // One gradient over solid colours: follow each blended run in order, so the text colour is
    // only "met" where the gradient really passes through it.
    const base = below(at + 1)[0]!;
    const above = paints.slice(0, at).reverse();
    const finish = (c: RGBA) =>
      above.reduce((acc, p) => (p.kind === 'solid' ? compositeOver(p.color, acc) : acc), compositeOver(c, base));
    const results: ContrastResult[] = [];
    for (const run of sampleRuns(only.stops, only.hard)) {
      const colors = run.map(finish);
      for (let i = 1; i < colors.length; i++) {
        if (Math.sign(lumGap(fg, colors[i - 1]!)) !== Math.sign(lumGap(fg, colors[i]!))) {
          return { ...evaluate(colors[i]!), ratio: 1, aa: false, aaa: false };
        }
      }
      results.push(...colors.map(evaluate));
    }
    return worst(results);
  }

  const candidates = below(0);
  if (gradients > 0 && fg.a >= 1) {
    // Several gradients: a cautious range test, since their colours combine in unknown ways.
    const lums = candidates.map(relativeLuminance);
    const lum = relativeLuminance(fg);
    if (lum >= Math.min(...lums) && lum <= Math.max(...lums)) return evaluate(fg);
  }
  return worst(candidates.map(evaluate));
}

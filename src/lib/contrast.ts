import { srgbChannelToLinear } from './color';
import type { ContrastResult, RGBA } from './types';

const WHITE: RGBA = { r: 255, g: 255, b: 255, a: 1 };

export function relativeLuminance(c: RGBA): number {
  return (
    0.2126 * srgbChannelToLinear(c.r) +
    0.7152 * srgbChannelToLinear(c.g) +
    0.0722 * srgbChannelToLinear(c.b)
  );
}

export function compositeOver(top: RGBA, bottom: RGBA): RGBA {
  const a = top.a + bottom.a * (1 - top.a);
  if (a === 0) return { r: 0, g: 0, b: 0, a: 0 };
  const mix = (t: number, b: number) => Math.round((t * top.a + b * bottom.a * (1 - top.a)) / a);
  return { r: mix(top.r, bottom.r), g: mix(top.g, bottom.g), b: mix(top.b, bottom.b), a };
}

export function contrastRatio(a: RGBA, b: RGBA): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

export function isLargeText(fontSizePx: number, fontWeight: number): boolean {
  return fontSizePx >= 24 || (fontSizePx >= 18.66 && fontWeight >= 700);
}

export function resolveBackground(layers: RGBA[]): RGBA {
  let result = WHITE;
  for (const layer of [...layers].reverse()) {
    result = compositeOver(layer, result);
  }
  return result;
}

export function evaluateContrast(
  fg: RGBA,
  bg: RGBA,
  largeText: boolean,
  approximate: boolean,
  gradient = false,
): ContrastResult {
  const solidBg = compositeOver(bg, WHITE);
  const solidFg = compositeOver(fg, solidBg);
  const ratio = contrastRatio(solidFg, solidBg);
  return {
    ratio: Math.round(ratio * 100) / 100,
    aa: ratio >= (largeText ? 3 : 4.5),
    aaa: ratio >= (largeText ? 4.5 : 7),
    largeText,
    approximate,
    gradient,
  };
}

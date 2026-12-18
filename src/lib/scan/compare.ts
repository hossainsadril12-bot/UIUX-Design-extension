import { compositeOver, contrastRatio } from '../contrast';
import type { RGBA } from '../types';

const WHITE: RGBA = { r: 255, g: 255, b: 255, a: 1 };

export interface ColorCompare {
  ratio: number;
  aa: boolean;
  aaLarge: boolean;
  aaa: boolean;
}

export function compareColors(fg: RGBA, bg: RGBA): ColorCompare {
  const solidBg = bg.a < 1 ? compositeOver(bg, WHITE) : bg;
  const solidFg = fg.a < 1 ? compositeOver(fg, solidBg) : fg;
  const ratio = contrastRatio(solidFg, solidBg);
  return { ratio: Math.round(ratio * 100) / 100, aa: ratio >= 4.5, aaLarge: ratio >= 3, aaa: ratio >= 7 };
}

import type { ColorFormats, RGBA } from './types';

const clamp = (n: number, min: number, max: number): number => Math.min(max, Math.max(min, n));
const round = (n: number, digits = 0): number => {
  const factor = 10 ** digits;
  return Math.round(n * factor) / factor;
};
const to255 = (n: number): number => clamp(Math.round(n), 0, 255);

export function srgbChannelToLinear(channel: number): number {
  const v = channel / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

function linearToSrgbChannel(v: number): number {
  const c = v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
  return to255(c * 255);
}

function parseHex(value: string): RGBA | null {
  const hex = value.slice(1);
  if (!/^[0-9a-f]+$/.test(hex)) return null;
  const full =
    hex.length === 3 || hex.length === 4
      ? hex
          .split('')
          .map((c) => c + c)
          .join('')
      : hex;
  if (full.length !== 6 && full.length !== 8) return null;
  const byte = (i: number) => parseInt(full.slice(i, i + 2), 16);
  return { r: byte(0), g: byte(2), b: byte(4), a: full.length === 8 ? byte(6) / 255 : 1 };
}

function splitArgs(body: string): { channels: string[]; alpha: string | null } {
  const slash = body.indexOf('/');
  const main = slash === -1 ? body : body.slice(0, slash);
  let alpha = slash === -1 ? null : body.slice(slash + 1).trim();
  const channels = main.split(/[\s,]+/).filter(Boolean);
  if (slash === -1 && body.includes(',') && channels.length === 4) {
    alpha = channels.pop() ?? null;
  }
  return { channels, alpha };
}

/** Number token. "50%" becomes 0.5 * percentScale. "none" is 0. */
function num(token: string, percentScale: number): number {
  if (token === 'none') return 0;
  if (token.endsWith('%')) return (parseFloat(token) / 100) * percentScale;
  return parseFloat(token);
}

function hue(token: string): number {
  if (token === 'none') return 0;
  if (token.endsWith('grad')) return parseFloat(token) * 0.9;
  if (token.endsWith('turn')) return parseFloat(token) * 360;
  if (token.endsWith('rad')) return (parseFloat(token) * 180) / Math.PI;
  return parseFloat(token);
}

function alphaOf(token: string | null): number {
  if (token === null) return 1;
  return clamp(num(token, 1), 0, 1);
}

function hslToRgb(h: number, s: number, l: number, a: number): RGBA {
  const sat = clamp(s, 0, 100) / 100;
  const light = clamp(l, 0, 100) / 100;
  const hh = ((h % 360) + 360) % 360;
  const k = (n: number) => (n + hh / 30) % 12;
  const chroma = sat * Math.min(light, 1 - light);
  const f = (n: number) => light - chroma * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return { r: to255(f(0) * 255), g: to255(f(8) * 255), b: to255(f(4) * 255), a };
}

function oklabToRgb(L: number, a: number, b: number, alpha: number): RGBA {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ ** 3;
  const m = m_ ** 3;
  const s = s_ ** 3;
  return {
    r: linearToSrgbChannel(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    g: linearToSrgbChannel(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    b: linearToSrgbChannel(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
    a: alpha,
  };
}

function rgbToOklab(color: RGBA): { L: number; a: number; b: number } {
  const lr = srgbChannelToLinear(color.r);
  const lg = srgbChannelToLinear(color.g);
  const lb = srgbChannelToLinear(color.b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

export function parseCssColor(input: string): RGBA | null {
  const value = input.trim().toLowerCase();
  if (value === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
  if (value.startsWith('#')) return parseHex(value);
  const match = /^([a-z]+)\((.*)\)$/.exec(value);
  if (!match) return null;
  const fn = match[1] ?? '';
  const { channels, alpha } = splitArgs(match[2] ?? '');
  const a = alphaOf(alpha);
  // Arity is checked before each read below, so these defaults never apply.
  const [c0 = '', c1 = '', c2 = ''] = channels;
  let result: RGBA | null = null;

  if ((fn === 'rgb' || fn === 'rgba') && channels.length === 3) {
    const [r = 0, g = 0, b = 0] = channels.map((t) => to255(num(t, 255)));
    result = { r, g, b, a };
  } else if ((fn === 'hsl' || fn === 'hsla') && channels.length === 3) {
    result = hslToRgb(hue(c0), num(c1, 100), num(c2, 100), a);
  } else if (fn === 'oklch' && channels.length === 3) {
    const L = num(c0, 1);
    const C = num(c1, 0.4);
    const H = (hue(c2) * Math.PI) / 180;
    result = oklabToRgb(L, C * Math.cos(H), C * Math.sin(H), a);
  } else if (fn === 'oklab' && channels.length === 3) {
    result = oklabToRgb(num(c0, 1), num(c1, 0.4), num(c2, 0.4), a);
  } else if (fn === 'color' && channels.length === 4 && c0 === 'srgb') {
    const [r = 0, g = 0, b = 0] = channels.slice(1).map((t) => to255(num(t, 1) * 255));
    result = { r, g, b, a };
  }

  if (!result || [result.r, result.g, result.b, result.a].some((n) => !Number.isFinite(n))) {
    return null;
  }
  return result;
}

export function toHsl(color: RGBA): { h: number; s: number; l: number } {
  const rn = color.r / 255;
  const gn = color.g / 255;
  const bn = color.b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l: l * 100 };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === rn) h = ((gn - bn) / d) % 6;
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return { h: (h * 60 + 360) % 360, s: s * 100, l: l * 100 };
}

export function toOklch(color: RGBA): { l: number; c: number; h: number } {
  const { L, a, b } = rgbToOklab(color);
  const c = Math.sqrt(a * a + b * b);
  const h = c < 1e-4 ? 0 : ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
  return { l: L, c, h };
}

const hexByte = (n: number) => n.toString(16).padStart(2, '0');
const alphaPart = (a: number) => (a < 1 ? ` / ${round(a, 2)}` : '');

export function toHex(c: RGBA): string {
  const base = `#${hexByte(c.r)}${hexByte(c.g)}${hexByte(c.b)}`;
  return c.a < 1 ? `${base}${hexByte(Math.round(c.a * 255))}` : base;
}

export function toRgbString(c: RGBA): string {
  return `rgb(${c.r} ${c.g} ${c.b}${alphaPart(c.a)})`;
}

export function toHslString(c: RGBA): string {
  const { h, s, l } = toHsl(c);
  return `hsl(${round(h)} ${round(s)}% ${round(l)}%${alphaPart(c.a)})`;
}

export function toOklchString(c: RGBA): string {
  const { l, c: chroma, h } = toOklch(c);
  return `oklch(${round(l * 100, 1)}% ${round(chroma, 3)} ${round(h, 1)}${alphaPart(c.a)})`;
}

export function formatColor(c: RGBA): ColorFormats {
  return { hex: toHex(c), rgb: toRgbString(c), hsl: toHslString(c), oklch: toOklchString(c) };
}

export function extractColorTokens(value: string): string[] {
  return value.match(/#[0-9a-f]{3,8}\b|(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\([^()]*\)/gi) ?? [];
}

export interface HSVA {
  h: number;
  s: number;
  v: number;
  a: number;
}

export function rgbToHsv(c: RGBA): HSVA {
  const r = c.r / 255;
  const g = c.g / 255;
  const b = c.b / 255;
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
  }
  return { h: (h * 60 + 360) % 360, s: max === 0 ? 0 : d / max, v: max, a: c.a };
}

export function hsvToRgb(c: HSVA): RGBA {
  const h = ((c.h % 360) + 360) % 360;
  const s = clamp(c.s, 0, 1);
  const v = clamp(c.v, 0, 1);
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return { r: to255(f(5) * 255), g: to255(f(3) * 255), b: to255(f(1) * 255), a: clamp(c.a, 0, 1) };
}

export type ColorFormat = 'hex' | 'rgb' | 'hsl' | 'oklch';

export function formatAs(c: RGBA, format: ColorFormat): string {
  switch (format) {
    case 'rgb':
      return toRgbString(c);
    case 'hsl':
      return toHslString(c);
    case 'oklch':
      return toOklchString(c);
    default:
      return toHex(c);
  }
}

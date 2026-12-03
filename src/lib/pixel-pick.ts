import { browser } from '#imports';
import { parseCssColor } from './color';
import type { CaptureResponse } from './messages';
import { capturePoint } from './pixel-math';
import type { RGBA } from './types';

interface EyeDropperLike {
  open(): Promise<{ sRGBHex: string }>;
}

export function hasEyeDropper(win: Window = window): boolean {
  return 'EyeDropper' in win;
}

export async function pickWithEyeDropper(): Promise<RGBA | null> {
  const Ctor = (window as unknown as { EyeDropper: new () => EyeDropperLike }).EyeDropper;
  try {
    const { sRGBHex } = await new Ctor().open();
    return parseCssColor(sRGBHex);
  } catch {
    return null; // user pressed Esc
  }
}

export function nextFrames(count: number): Promise<void> {
  return new Promise((resolve) => {
    const step = (left: number) => {
      if (left === 0) resolve();
      else requestAnimationFrame(() => step(left - 1));
    };
    step(count);
  });
}

export async function captureTabPixel(clientX: number, clientY: number): Promise<RGBA | null> {
  const response = (await browser.runtime.sendMessage({ type: 'capture-visible-tab' })) as
    | CaptureResponse
    | undefined;
  if (!response?.ok) return null;

  const image = new Image();
  image.src = response.dataUrl;
  await image.decode();

  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(image, 0, 0);

  const { x, y } = capturePoint(clientX, clientY, image.naturalWidth, window.innerWidth);
  if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) return null;
  const [r = 0, g = 0, b = 0] = ctx.getImageData(x, y, 1, 1).data;
  return { r, g, b, a: 1 };
}

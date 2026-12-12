import { storage } from '#imports';
import type { ColorFormat } from './color-format';

export type Theme = 'dark' | 'light';

export const themeItem = storage.defineItem<Theme>('local:pixelLens.theme', {
  fallback: 'dark',
});

export const colorFormatItem = storage.defineItem<ColorFormat>('local:pixelLens.colorFormat', {
  fallback: 'hex',
});

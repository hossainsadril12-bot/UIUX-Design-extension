import { storage } from '#imports';

export type Theme = 'dark' | 'light';

export const themeItem = storage.defineItem<Theme>('local:pixelLens.theme', {
  fallback: 'dark',
});

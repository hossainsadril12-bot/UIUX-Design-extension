import { storage } from '#imports';
import type { CodeFormat } from './codegen/formats';
import type { ColorFormat } from './color-format';
import type { PromptTarget } from './prompt/targets';

export type Theme = 'dark' | 'light';

export const themeItem = storage.defineItem<Theme>('local:pixelLens.theme', {
  fallback: 'dark',
});

export const colorFormatItem = storage.defineItem<ColorFormat>('local:pixelLens.colorFormat', {
  fallback: 'hex',
});

export const promptTargetItem = storage.defineItem<PromptTarget>('local:pixelLens.promptTarget', {
  fallback: 'html-css',
});

export const codeFormatItem = storage.defineItem<CodeFormat>('local:pixelLens.codeFormat', {
  fallback: 'html-css',
});

export const mergeDeltaEItem = storage.defineItem<number>('local:pixelLens.mergeDeltaE', {
  fallback: 2,
});

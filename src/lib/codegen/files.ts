import type { Capture } from '../capture/types';

export interface FileNames {
  prompt: string;
  html: string;
  jsx: string;
  cssModule: string;
}

export function fileNames(capture: Capture): FileNames {
  const tag = capture.rootTag.toLowerCase().replace(/[^a-z0-9-]/g, '');
  const base = capture.scope === 'page' ? 'page' : tag === '' ? 'element' : tag;
  return {
    prompt: `${base}-component-prompt.md`,
    html: `${base}-component.html`,
    jsx: 'Component.jsx',
    cssModule: 'Component.module.css',
  };
}

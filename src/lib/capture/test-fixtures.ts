import type { CaptureChild, CaptureNode } from './types';

/** A capture node with empty defaults; pass only what a test needs. */
export function makeNode(partial: Partial<CaptureNode> & { tag: string }): CaptureNode {
  return {
    kind: 'element',
    attrs: [],
    text: '',
    inline: false,
    styles: {},
    pseudo: [],
    states: {},
    geometry: { x: 0, y: 0, width: 0, height: 0 },
    svg: null,
    image: null,
    backgroundUrls: [],
    font: null,
    children: [],
    className: '',
    ...partial,
  };
}

export const el = (node: CaptureNode): CaptureChild => ({ type: 'element', node });
export const txt = (text: string): CaptureChild => ({ type: 'text', text });

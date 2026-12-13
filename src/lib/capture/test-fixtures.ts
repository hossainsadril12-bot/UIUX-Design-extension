import type { Capture, CaptureChild, CaptureNode, Declarations, StyleClass, SvgNode } from './types';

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

const cls = (name: string, styles: Declarations, uses = 1, part = 0): StyleClass => ({
  name,
  styles,
  pseudo: [],
  states: {},
  part,
  uses,
});

/** An element capture of a small card, used by the code and prompt tests. */
export function sampleCapture(): Capture {
  const icon: SvgNode = {
    tag: 'svg',
    attrs: [
      ['viewBox', '0 0 24 24'],
      ['stroke-width', '2'],
    ],
    children: [{ tag: 'path', attrs: [['d', 'M4 12h16'], ['stroke-linecap', 'round']], children: [] }],
  };
  const title = makeNode({
    tag: 'h3',
    text: 'Starter plan',
    children: [txt('Starter plan')],
    className: 'c2',
    geometry: { x: 16, y: 16, width: 288, height: 28 },
    font: { family: 'Inter', weight: '600' },
  });
  const body = makeNode({
    tag: 'p',
    text: 'Use {props} & <tags>',
    children: [txt('Use {props} & <tags>')],
    className: 'c3',
    geometry: { x: 16, y: 52, width: 288, height: 20 },
    font: { family: 'Inter', weight: '400' },
  });
  const one = makeNode({ tag: 'li', text: 'One', children: [txt('One')], className: 'c5', geometry: { x: 16, y: 80, width: 288, height: 24 } });
  const two = makeNode({ tag: 'li', text: 'Two', children: [txt('Two')], className: 'c5', geometry: { x: 16, y: 104, width: 288, height: 24 } });
  const list = makeNode({ tag: 'ul', children: [el(one), el(two)], className: 'c4', geometry: { x: 16, y: 80, width: 288, height: 48 } });
  const svg = makeNode({ tag: 'svg', kind: 'svg', svg: icon, className: 'c6', geometry: { x: 16, y: 136, width: 24, height: 24 } });
  const img = makeNode({
    tag: 'img',
    kind: 'img',
    attrs: [
      ['alt', 'Preview'],
      ['src', 'https://example.com/a.png'],
    ],
    className: 'c7',
    geometry: { x: 16, y: 168, width: 288, height: 216 },
    image: { src: 'https://example.com/a.png', naturalWidth: 800, naturalHeight: 600, width: 288, height: 216 },
  });
  const canvas = makeNode({ tag: 'canvas', kind: 'placeholder', className: 'c8', geometry: { x: 16, y: 392, width: 300, height: 150 } });
  const link = makeNode({
    tag: 'a',
    attrs: [['href', 'https://example.com/buy']],
    text: 'Buy',
    children: [txt('Buy')],
    className: 'c9',
    geometry: { x: 16, y: 550, width: 288, height: 40 },
  });
  const root = makeNode({
    tag: 'div',
    className: 'c1',
    geometry: { x: 0, y: 0, width: 320, height: 600 },
    backgroundUrls: ['https://example.com/bg.png'],
    children: [el(title), el(body), el(list), el(svg), el(img), el(canvas), el(link)],
  });
  return {
    scope: 'element',
    rootTag: 'div',
    meta: { origin: 'https://example.com', viewportWidth: 1280, pageWidth: 1280, pageHeight: 3000, pageBackground: '#f9fafb' },
    parts: [{ name: 'div', root, count: 10 }],
    classes: [
      cls('c1', {
        display: 'flex',
        'flex-direction': 'column',
        'border-top-left-radius': '12px',
        'background-color': 'rgb(255, 255, 255)',
        'box-shadow': 'rgba(0, 0, 0, 0.1) 0px 1px 2px 0px',
        width: '320px',
      }),
      cls('c2', { color: 'rgb(26, 26, 26)', 'font-size': '20px', 'font-weight': '600' }),
      cls('c3', { color: 'rgb(75, 85, 99)' }),
      cls('c4', { 'padding-left': '0px' }),
      cls('c5', { 'padding-top': '4px' }, 2),
      cls('c6', { color: 'rgb(29, 78, 216)', width: '24px', height: '24px' }),
      cls('c7', { width: '288px', height: '216px' }),
      cls('c8', { display: 'inline', width: '300px', height: '150px' }),
      {
        name: 'c9',
        styles: { color: 'rgb(29, 78, 216)' },
        pseudo: [{ kind: 'before', content: '"→"', styles: { 'margin-right': '4px' } }],
        states: { hover: { color: 'rgb(30, 64, 175)' }, 'focus-visible': { 'outline-color': 'rgb(29, 78, 216)' } },
        part: 0,
        uses: 1,
      },
    ],
    tokens: {
      colors: [
        { hex: '#1d4ed8', oklch: 'oklch(48.8% 0.217 264.4)', variable: '--brand', uses: 3 },
        { hex: '#1a1a1a', oklch: 'oklch(21.8% 0 0)', variable: null, uses: 1 },
        { hex: '#4b5563', oklch: 'oklch(44.6% 0.026 256.8)', variable: null, uses: 1 },
        { hex: '#ffffff', oklch: 'oklch(100% 0 0)', variable: null, uses: 1 },
        { hex: '#1e40af', oklch: 'oklch(42.4% 0.181 265.6)', variable: null, uses: 1 },
        { hex: '#0000001a', oklch: 'oklch(0% 0 0 / 0.1)', variable: null, uses: 1 },
      ],
      fonts: [
        {
          family: 'Inter',
          weights: ['400', '600'],
          source: 'google',
          googleHref: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;600&display=swap',
          uses: 2,
        },
        { family: 'Georgia', weights: ['400'], source: 'local', googleHref: null, uses: 1 },
      ],
      spacing: ['4px', '16px'],
      radii: ['12px'],
      shadows: ['rgba(0, 0, 0, 0.1) 0px 1px 2px 0px'],
    },
    blockedSheets: ['https://cdn.example.net/theme.css'],
    count: 10,
  };
}

/** A whole-page capture with two sections; class c2 is used in both. */
export function samplePageCapture(): Capture {
  const home = () =>
    makeNode({ tag: 'a', attrs: [['href', 'https://example.com/']], text: 'Home', children: [txt('Home')], className: 'c2' });
  const header = makeNode({ tag: 'header', className: 'c1', geometry: { x: 0, y: 0, width: 1280, height: 64 }, children: [el(home())] });
  const title = makeNode({ tag: 'h1', text: 'Hello', children: [txt('Hello')], className: 'c4', font: { family: 'Inter', weight: '600' } });
  const hero = makeNode({
    tag: 'section',
    className: 'c3',
    geometry: { x: 0, y: 0, width: 1280, height: 480 },
    children: [el(title), el(home())],
  });
  return {
    scope: 'page',
    rootTag: 'page',
    meta: { origin: 'https://example.com', viewportWidth: 1280, pageWidth: 1280, pageHeight: 544, pageBackground: '#f9fafb' },
    parts: [
      { name: 'Header', root: header, count: 2 },
      { name: 'Hero: Big idea', root: hero, count: 3 },
    ],
    classes: [
      cls('c1', { position: 'sticky', top: '0px', 'background-color': 'rgb(255, 255, 255)' }),
      { ...cls('c2', { color: 'rgb(29, 78, 216)' }, 2), states: { hover: { color: 'rgb(30, 64, 175)' } } },
      cls('c3', { 'padding-top': '48px' }, 1, 1),
      cls('c4', { 'font-size': '40px' }, 1, 1),
    ],
    tokens: {
      colors: [
        { hex: '#1d4ed8', oklch: 'oklch(48.8% 0.217 264.4)', variable: null, uses: 2 },
        { hex: '#ffffff', oklch: 'oklch(100% 0 0)', variable: null, uses: 1 },
      ],
      fonts: [
        {
          family: 'Inter',
          weights: ['600'],
          source: 'google',
          googleHref: 'https://fonts.googleapis.com/css2?family=Inter:wght@600&display=swap',
          uses: 1,
        },
      ],
      spacing: ['48px'],
      radii: [],
      shadows: [],
    },
    blockedSheets: [],
    count: 5,
  };
}

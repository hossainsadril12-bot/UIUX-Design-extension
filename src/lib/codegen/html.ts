import type { Capture, CaptureNode, SvgNode } from '../capture/types';
import { renderCss } from './css';
import { commentText, escapeAttr, escapeText, styleBlockSafe } from './escape';

export const VOID_TAGS: ReadonlySet<string> = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr',
]);

export interface HtmlOptions {
  /** Adds "<!-- W×H @ x,y -->" after each element (prompt Structure). */
  annotate?: boolean;
  /** Replaces SVG contents with a comment naming the asset (prompt Structure). */
  svgLabel?: (node: CaptureNode) => string;
}

/** Defence in depth: only well-formed attribute names are written. */
const ATTR_NAME = /^[A-Za-z_:][-\w:.]*$/;
const attrText = (attrs: readonly [string, string][]) =>
  attrs
    .filter(([name]) => ATTR_NAME.test(name))
    .map(([name, value]) => ` ${name}="${escapeAttr(value)}"`)
    .join('');
/** Defence in depth: only well-formed tag names are written; anything else is dropped with its subtree. */
const TAG_NAME = /^[A-Za-z][A-Za-z0-9-]*$/;
const REMOVED = '<!-- removed: unsupported element -->';
const classAttr = (name: string): [string, string][] => (name ? [['class', name]] : []);
const geometryNote = (node: CaptureNode) =>
  ` <!-- ${node.geometry.width}×${node.geometry.height} @ ${node.geometry.x},${node.geometry.y} -->`;

/** Children stay on one line when there is text or an inline element (line breaks there would render as spaces). */
export const isInlineContent = (node: CaptureNode): boolean =>
  node.children.some((c) => c.type === 'text' || c.node.inline);

function svgLines(node: SvgNode, extra: [string, string][], depth: number): string[] {
  const pad = '  '.repeat(depth);
  const open = `${pad}<${node.tag}${attrText([...extra, ...node.attrs])}`;
  const kept = node.children;
  if (kept.length === 0) return [`${open} />`];
  if (kept.every((c) => typeof c === 'string')) {
    return [`${open}>${kept.map((c) => (typeof c === 'string' ? escapeText(c) : '')).join('')}</${node.tag}>`];
  }
  return [
    `${open}>`,
    ...kept.flatMap((c) => {
      if (typeof c === 'string') return [`${pad}  ${escapeText(c)}`];
      return TAG_NAME.test(c.tag) ? svgLines(c, [], depth + 1) : [`${pad}  ${REMOVED}`];
    }),
    `${pad}</${node.tag}>`,
  ];
}

export function svgMarkup(svg: SvgNode, className = ''): string {
  return svgLines(svg, classAttr(className), 0).join('\n');
}

function nodeLines(node: CaptureNode, depth: number, options: HtmlOptions): string[] {
  const pad = '  '.repeat(depth);
  const note = options.annotate ? geometryNote(node) : '';
  if (!TAG_NAME.test(node.tag) && node.kind !== 'placeholder') return [`${pad}${REMOVED}`];
  if (node.kind === 'svg' && node.svg) {
    if (options.svgLabel) {
      return [`${pad}<svg${attrText(classAttr(node.className))}><!-- ${commentText(options.svgLabel(node))} --></svg>${note}`];
    }
    const [first = '', ...rest] = svgLines(node.svg, classAttr(node.className), depth);
    return [first + note, ...rest];
  }
  if (node.kind === 'placeholder') {
    const attrs = attrText([...classAttr(node.className), ['data-placeholder', node.tag]]);
    return [`${pad}<div${attrs}><!-- ${commentText(node.tag)} placeholder, ${node.geometry.width}×${node.geometry.height} px --></div>${note}`];
  }
  const open = `${pad}<${node.tag}${attrText([...classAttr(node.className), ...node.attrs])}>`;
  const close = `</${node.tag}>`;
  if (VOID_TAGS.has(node.tag)) return [open + note];
  if (node.children.length === 0) return [open + close + note];
  if (isInlineContent(node)) {
    const inner = node.children
      .map((c) => (c.type === 'text' ? escapeText(c.text) : inlineMarkup(c.node, options)))
      .join('');
    return [open + inner + close + note];
  }
  return [
    open + note,
    ...node.children.flatMap((c) => (c.type === 'element' ? nodeLines(c.node, depth + 1, options) : [])),
    pad + close,
  ];
}

/** One element on one line, for use inside inline content. */
function inlineMarkup(node: CaptureNode, options: HtmlOptions): string {
  return nodeLines(node, 0, { ...options, annotate: false })
    .map((line) => line.trim())
    .join('');
}

export function renderHtmlTree(root: CaptureNode, options: HtmlOptions = {}): string {
  return nodeLines(root, 0, options).join('\n');
}

export function renderHtmlBody(capture: Capture): string {
  if (capture.scope === 'element') return capture.parts.map((p) => renderHtmlTree(p.root)).join('\n');
  return capture.parts.map((p) => `<!-- Section: ${commentText(p.name)} -->\n${renderHtmlTree(p.root)}`).join('\n\n');
}

/** The single downloadable .html file: font links, one <style> block, the captured tree. */
export function renderHtmlDocument(capture: Capture): string {
  const title = capture.scope === 'page' ? 'Page' : `${capture.rootTag} component`;
  const links = capture.tokens.fonts.flatMap((f) =>
    f.googleHref ? [`  <link rel="stylesheet" href="${escapeAttr(f.googleHref)}">`] : [],
  );
  const body =
    capture.scope === 'page'
      ? `body {\n  margin: 0;\n  background-color: ${capture.meta.pageBackground};\n}`
      : 'body {\n  margin: 0;\n}';
  const css = styleBlockSafe([body, renderCss(capture.classes)].filter((s) => s !== '').join('\n\n'));
  return [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '  <meta charset="utf-8">',
    '  <meta name="viewport" content="width=device-width, initial-scale=1">',
    `  <title>${escapeText(title)}</title>`,
    ...links,
    '  <style>',
    css,
    '  </style>',
    '</head>',
    '<body>',
    renderHtmlBody(capture),
    '</body>',
    '</html>',
    '',
  ].join('\n');
}

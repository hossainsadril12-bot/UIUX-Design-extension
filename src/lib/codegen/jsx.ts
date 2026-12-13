import type { Capture, CaptureNode, SvgNode } from '../capture/types';
import { isInlineContent, VOID_TAGS } from './html';

const SVG_SPECIAL: Record<string, string> = {
  'xlink:href': 'xlinkHref',
  'xml:space': 'xmlSpace',
  'xmlns:xlink': 'xmlnsXlink',
  tabindex: 'tabIndex',
  crossorigin: 'crossOrigin',
};

/** The JSX name of an HTML or SVG attribute, or null when JSX has none. */
export function jsxAttrName(name: string, svg: boolean): string | null {
  if (name === 'class') return 'className';
  if (name === 'for') return 'htmlFor';
  if (name.startsWith('aria-') || name.startsWith('data-')) return name;
  if (!svg) return name;
  const special = SVG_SPECIAL[name];
  if (special) return special;
  if (name.includes(':')) return null;
  return name.replace(/-([a-z])/g, (_match: string, letter: string) => letter.toUpperCase());
}

/** A plain string attribute when safe; else a JS string expression (JSX decodes "&" entities in plain strings). */
export function jsxAttrValue(value: string): string {
  return /["&\n]/.test(value) ? `{${JSON.stringify(value)}}` : `"${value}"`;
}

/** Plain JSX text when it has no { } < > & and no space at either end; else a JS string expression. */
export function jsxText(text: string): string {
  return /^[^{}<>&\s](?:[^{}<>&]*[^{}<>&\s])?$/.test(text) ? text : `{${JSON.stringify(text)}}`;
}

export function componentName(name: string, taken: Set<string>): string {
  const words = name.replace(/[^A-Za-z0-9]+/g, ' ').trim().split(' ').filter((w) => w !== '');
  let base = words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join('');
  if (base === '') base = 'Section';
  if (/^[0-9]/.test(base)) base = `Section${base}`;
  if (base === 'Page' || base === 'Component') base = `${base}Section`;
  let candidate = base;
  let n = 2;
  while (taken.has(candidate)) candidate = `${base}${n++}`;
  taken.add(candidate);
  return candidate;
}

/** Defence in depth, same rule as the HTML writer: only well-formed attribute names are written. */
const ATTR_NAME = /^[A-Za-z_:][-\w:.]*$/;
/** What JSX accepts as an attribute name (no ".", no ":"). */
const JSX_ATTR_NAME = /^[A-Za-z_][\w-]*$/;
/** What JSX accepts as a tag name. Namespaced editor tags (inkscape:, rdf:) do not match. */
const JSX_TAG_NAME = /^[A-Za-z][A-Za-z0-9]*$/;
/** Tags each captured HTML attribute may be written on in JSX (global attributes are allowed everywhere). */
const TAG_ATTRIBUTES: Record<string, readonly string[]> = {
  alt: ['img', 'area', 'input'],
  src: ['img', 'source', 'video', 'audio', 'iframe', 'embed', 'track', 'input', 'script'],
  type: ['input', 'button', 'source', 'embed', 'link', 'script', 'style', 'ol', 'a', 'object'],
  placeholder: ['input', 'textarea'],
  href: ['a', 'area', 'link', 'base'],
};
const allowedOn = (tag: string, attr: string): boolean => {
  const tags = TAG_ATTRIBUTES[attr];
  return tags === undefined || tags.includes(tag);
};
const REMOVED = '{/* removed: unsupported element */}';
const classProp = (className: string) => (className ? ` className={styles.${className}}` : '');
const attrsJsx = (attrs: readonly [string, string][], svg: boolean, tag = '') =>
  attrs
    .flatMap(([n, v]) => {
      if (!ATTR_NAME.test(n)) return [];
      if (!svg && !allowedOn(tag, n)) return [];
      const name = jsxAttrName(n, svg);
      if (name === null || !JSX_ATTR_NAME.test(name)) return [];
      // React types tabIndex as a number, so an integer value is written as one.
      if (name === 'tabIndex' && /^-?\d+$/.test(v)) return [` ${name}={${Number(v)}}`];
      return [` ${name}=${jsxAttrValue(v)}`];
    })
    .join('');

function svgJsx(node: SvgNode, className: string, depth: number): string[] {
  const pad = '  '.repeat(depth);
  const kept = node.children;
  const open = `${pad}<${node.tag}${classProp(className)}${attrsJsx(node.attrs, true)}`;
  if (kept.length === 0) return [`${open} />`];
  if (kept.every((c) => typeof c === 'string')) {
    return [`${open}>${kept.map((c) => (typeof c === 'string' ? jsxText(c) : '')).join('')}</${node.tag}>`];
  }
  return [
    `${open}>`,
    ...kept.flatMap((c) => {
      if (typeof c === 'string') return [`${pad}  ${jsxText(c)}`];
      return JSX_TAG_NAME.test(c.tag) ? svgJsx(c, '', depth + 1) : [`${pad}  ${REMOVED}`];
    }),
    `${pad}</${node.tag}>`,
  ];
}

function nodeJsx(node: CaptureNode, depth: number): string[] {
  const pad = '  '.repeat(depth);
  if (node.kind === 'svg' && node.svg) return svgJsx(node.svg, node.className, depth);
  if (node.kind === 'placeholder') {
    return [
      `${pad}<div${classProp(node.className)} data-placeholder="${node.tag}">{/* ${node.tag} placeholder, ${node.geometry.width}×${node.geometry.height} px */}</div>`,
    ];
  }
  // JSX has no name for a custom element (or any tag with a dash): it is written as a span that records the name.
  const customName = JSX_TAG_NAME.test(node.tag) ? null : node.tag;
  if (customName !== null && !/^[a-z][a-z0-9-]*$/.test(customName)) return [`${pad}${REMOVED}`];
  // A custom element is inline by default, so it becomes a span (a div would change the layout).
  const tag = customName === null ? node.tag : 'span';
  const marker = customName === null ? '' : ` data-element="${customName}"`;
  const open = `${pad}<${tag}${classProp(node.className)}${marker}${attrsJsx(node.attrs, false, tag)}`;
  if (VOID_TAGS.has(tag) || node.children.length === 0) return [`${open} />`];
  if (isInlineContent(node)) {
    const inner = node.children
      .map((c) => (c.type === 'text' ? jsxText(c.text) : nodeJsx(c.node, 0).map((l) => l.trim()).join('')))
      .join('');
    return [`${open}>${inner}</${tag}>`];
  }
  return [
    `${open}>`,
    ...node.children.flatMap((c) => (c.type === 'element' ? nodeJsx(c.node, depth + 1) : [])),
    `${pad}</${tag}>`,
  ];
}

export function jsxTree(root: CaptureNode, depth = 0): string {
  return nodeJsx(root, depth).join('\n');
}

const IMPORT = "import styles from './Component.module.css';";
const body = (root: CaptureNode) => ['  return (', jsxTree(root, 2), '  );'];

export function renderJsx(capture: Capture): string {
  if (capture.scope === 'element') {
    const root = capture.parts[0]?.root;
    return [IMPORT, '', 'export default function Component() {', ...(root ? body(root) : ['  return null;']), '}', ''].join('\n');
  }
  const taken = new Set<string>();
  const names = capture.parts.map((p) => componentName(p.name, taken));
  const sections = capture.parts.flatMap((p, i) => [`export function ${names[i] ?? 'Section'}() {`, ...body(p.root), '}', '']);
  return [
    IMPORT,
    '',
    ...sections,
    'export default function Page() {',
    '  return (',
    '    <>',
    ...names.map((n) => `      <${n} />`),
    '    </>',
    '  );',
    '}',
    '',
  ].join('\n');
}

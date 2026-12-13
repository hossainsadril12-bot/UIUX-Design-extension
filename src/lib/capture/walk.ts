import { countSvgDescendants, isKeptSvgElement } from './assets';
import { collapseWhitespace, keptAttributes, tagOf } from './identity';
import type { CaptureChild, CaptureDeps, CaptureNode, NodeKind } from './types';

export const ELEMENT_LIMIT = 5000;

const SVG_NS = 'http://www.w3.org/2000/svg';
const TEXT_NODE = 3;
const ELEMENT_NODE = 1;
const SKIPPED_TAGS = new Set(['script', 'style', 'template', 'noscript', 'link', 'meta']);
const PLACEHOLDER_TAGS = new Set(['canvas', 'video', 'iframe']);

export type WalkDeps = Pick<CaptureDeps, 'getStyle' | 'isExcluded' | 'baseUrl'>;
type SkipDeps = Pick<WalkDeps, 'getStyle' | 'isExcluded'>;

export type Look = Pick<CaptureNode, 'styles' | 'pseudo' | 'states' | 'geometry' | 'svg' | 'image' | 'backgroundUrls' | 'font'>;

export interface LookInput {
  kind: NodeKind;
  isRoot: boolean;
  hasChildren: boolean;
  hasText: boolean;
}

export type Describe = (el: Element, input: LookInput) => Look;

export type WalkResult =
  | { ok: true; root: CaptureNode; count: number; elements: Map<CaptureNode, Element> }
  | { ok: false; count: number };

export function kindOf(el: Element): NodeKind {
  if (el.namespaceURI === SVG_NS) return isKeptSvgElement(el) ? 'svg' : 'placeholder';
  const tag = tagOf(el);
  if (tag === 'img') return 'img';
  if (PLACEHOLDER_TAGS.has(tag)) return 'placeholder';
  return 'element';
}

export function isSkipped(el: Element, deps: SkipDeps): boolean {
  if (SKIPPED_TAGS.has(tagOf(el)) || deps.isExcluded(el)) return true;
  if (el.namespaceURI === SVG_NS && !isKeptSvgElement(el)) return true;
  return deps.getStyle(el).getPropertyValue('display').trim() === 'none';
}

/** Child nodes as rendered: an open shadow root replaces the light children; a slot shows what is assigned to it. */
export function renderedChildNodes(el: Element): Node[] {
  const source = el.shadowRoot ? Array.from(el.shadowRoot.childNodes) : Array.from(el.childNodes);
  return source.flatMap((node): Node[] => {
    if (node.nodeType === ELEMENT_NODE && (node as Element).localName === 'slot') {
      const slot = node as HTMLSlotElement;
      const assigned = slot.assignedNodes({ flatten: true });
      return assigned.length > 0 ? assigned : renderedChildNodes(slot);
    }
    return [node];
  });
}

export function visibleChildren(el: Element, deps: SkipDeps): Element[] {
  if (kindOf(el) !== 'element') return [];
  return renderedChildNodes(el).filter(
    (n): n is Element => n.nodeType === ELEMENT_NODE && !isSkipped(n as Element, deps),
  );
}

/** Elements a capture of root would hold. Counting stops at limit + 1. */
export function countElements(root: Element, deps: SkipDeps, limit = ELEMENT_LIMIT): number {
  let count = 0;
  const stack: Element[] = [root];
  while (stack.length > 0 && count <= limit) {
    const el = stack.pop();
    if (!el) break;
    count += 1;
    if (kindOf(el) === 'svg') count += countSvgDescendants(el, limit - count + 1);
    for (const child of visibleChildren(el, deps)) stack.push(child);
  }
  return count;
}

type Entry = { child: CaptureChild; inline: boolean };

/** Whitespace-only text renders only between two pieces of inline content. */
function keepSignificantSpace(entries: Entry[]): CaptureChild[] {
  return entries
    .filter((entry, i) => {
      if (entry.child.type !== 'text' || entry.child.text.trim() !== '') return true;
      const prev = entries[i - 1];
      const next = entries[i + 1];
      return prev !== undefined && next !== undefined && prev.inline && next.inline;
    })
    .map((entry) => entry.child);
}

export function captureTree(root: Element, deps: WalkDeps, describe: Describe, limit = ELEMENT_LIMIT): WalkResult {
  const count = countElements(root, deps, limit);
  if (count > limit) return { ok: false, count };
  const elements = new Map<CaptureNode, Element>();

  const visit = (el: Element, isRoot: boolean): CaptureNode => {
    const kind = kindOf(el);
    const entries: Entry[] = [];
    if (kind === 'element') {
      for (const child of renderedChildNodes(el)) {
        if (child.nodeType === TEXT_NODE) {
          const text = collapseWhitespace(child.textContent ?? '');
          if (text !== '') entries.push({ child: { type: 'text', text }, inline: true });
        } else if (child.nodeType === ELEMENT_NODE && !isSkipped(child as Element, deps)) {
          const node = visit(child as Element, false);
          entries.push({ child: { type: 'element', node }, inline: node.inline });
        }
      }
    }
    const children = keepSignificantSpace(entries);
    const text = children
      .flatMap((c) => (c.type === 'text' && c.text.trim() !== '' ? [c.text.trim()] : []))
      .join(' ');
    const look = describe(el, {
      kind,
      isRoot,
      hasChildren: children.some((c) => c.type === 'element'),
      hasText: text !== '',
    });
    const node: CaptureNode = {
      tag: tagOf(el),
      kind,
      attrs: keptAttributes(el, deps.baseUrl),
      text,
      inline: deps.getStyle(el).getPropertyValue('display').trim().startsWith('inline'),
      ...look,
      children,
      className: '',
    };
    elements.set(node, el);
    return node;
  };

  return { ok: true, root: visit(root, true), count, elements };
}

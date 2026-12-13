import { collapseWhitespace, tagOf } from './identity';
import { countElements, ELEMENT_LIMIT, visibleChildren, type WalkDeps } from './walk';

type SectionDeps = Pick<WalkDeps, 'getStyle' | 'isExcluded'>;

export const LANDMARKS: ReadonlySet<string> = new Set(['header', 'nav', 'main', 'section', 'footer', 'aside']);
const MAX_NAME = 40;

export interface PageSection {
  root: Element;
  name: string;
}

const isPinned = (el: Element, deps: SectionDeps) => {
  const position = deps.getStyle(el).getPropertyValue('position').trim();
  return position === 'fixed' || position === 'sticky';
};

export function sectionName(el: Element, fallback: string): string {
  const tag = tagOf(el);
  if (LANDMARKS.has(tag)) return tag.charAt(0).toUpperCase() + tag.slice(1);
  const heading = el.querySelector('h1, h2, h3, h4, h5, h6');
  const text = collapseWhitespace(heading?.textContent ?? '').trim();
  if (text !== '') return text.length > MAX_NAME ? `${text.slice(0, MAX_NAME).trimEnd()}…` : text;
  const label = (el.getAttribute('aria-label') ?? '').trim();
  return label !== '' ? label : fallback;
}

export function uniqueNames(names: readonly string[]): string[] {
  const used = new Set<string>();
  return names.map((name) => {
    let candidate = name;
    let n = 2;
    while (used.has(candidate)) candidate = `${name} ${n++}`;
    used.add(candidate);
    return candidate;
  });
}

/** Outermost fixed or sticky descendants (not el itself), in document order. */
export function pinnedDescendants(el: Element, deps: SectionDeps): Element[] {
  const out: Element[] = [];
  const stack = visibleChildren(el, deps).reverse();
  while (stack.length > 0) {
    const current = stack.pop();
    if (!current) break;
    if (isPinned(current, deps)) {
      out.push(current);
      continue;
    }
    const kids = visibleChildren(current, deps);
    for (let i = kids.length - 1; i >= 0; i -= 1) {
      const kid = kids[i];
      if (kid) stack.push(kid);
    }
  }
  return out;
}

/** Section roots in order: below any single-child wrappers of <body>; fixed/sticky elements are their own sections. */
export function findSections(doc: Document, deps: SectionDeps): Element[] {
  let container: Element | null = doc.body;
  if (!container) return [];
  for (;;) {
    const kids = visibleChildren(container, deps);
    const only = kids.length === 1 ? kids[0] : undefined;
    if (!only || isPinned(only, deps) || visibleChildren(only, deps).length === 0) break;
    container = only;
  }
  return visibleChildren(container, deps).flatMap((top) => [top, ...pinnedDescendants(top, deps)]);
}

/** Deps for capturing one section: other section roots inside it are left out. */
export function withPinnedExcluded<D extends SectionDeps>(deps: D, root: Element, pinned: ReadonlySet<Element>): D {
  return { ...deps, isExcluded: (el: Element) => deps.isExcluded(el) || (el !== root && pinned.has(el)) };
}

export function fitSections(
  roots: readonly Element[],
  deps: SectionDeps,
  pinned: ReadonlySet<Element>,
  limit = ELEMENT_LIMIT,
): PageSection[] {
  const out: PageSection[] = [];
  const fit = (section: PageSection) => {
    const partDeps = withPinnedExcluded(deps, section.root, pinned);
    if (countElements(section.root, partDeps, limit) <= limit) {
      out.push(section);
      return;
    }
    visibleChildren(section.root, partDeps).forEach((child, i) =>
      fit({ root: child, name: sectionName(child, `${section.name} part ${i + 1}`) }),
    );
  };
  roots.forEach((root, i) => fit({ root, name: sectionName(root, `Section ${i + 1}`) }));
  const names = uniqueNames(out.map((s) => s.name));
  return out.map((s, i) => ({ root: s.root, name: names[i] ?? s.name }));
}

import { assignStyleClasses } from './classes';
import { tagOf } from './identity';
import { findSections, fitSections, withPinnedExcluded } from './sections';
import { describeElement } from './styles';
import { extractTokens } from './tokens';
import type { Capture, CaptureDeps, CaptureNode, CapturePart, CaptureResult } from './types';
import { captureTree } from './walk';

const SVG_NS = 'http://www.w3.org/2000/svg';

function assemble(
  scope: Capture['scope'],
  rootTag: string,
  parts: CapturePart[],
  elements: Map<CaptureNode, Element>,
  deps: CaptureDeps,
): Capture {
  const roots = parts.map((p) => p.root);
  const classes = assignStyleClasses(roots);
  const tokens = extractTokens(roots, {
    variableFor: (node, property) => {
      const element = elements.get(node);
      return element ? deps.variableFor(element, property) : null;
    },
    fontSource: deps.fontSource,
  });
  return {
    scope,
    rootTag,
    meta: deps.meta,
    parts,
    classes,
    tokens,
    blockedSheets: [...deps.blockedSheets],
    count: parts.reduce((n, p) => n + p.count, 0),
  };
}

export function captureElement(target: Element, deps: CaptureDeps): CaptureResult {
  // A shape inside an SVG cannot stand alone: capture its <svg>.
  const root = target.namespaceURI === SVG_NS && target.localName !== 'svg' ? (target.closest('svg') ?? target) : target;
  const walked = captureTree(root, deps, describeElement(deps, root));
  if (!walked.ok) return { ok: false, reason: 'too-large', count: walked.count };
  const tag = tagOf(root);
  const part: CapturePart = { name: tag, root: walked.root, count: walked.count };
  return { ok: true, capture: assemble('element', tag, [part], walked.elements, deps) };
}

export function capturePage(doc: Document, deps: CaptureDeps): Capture {
  const sectionRoots = findSections(doc, deps);
  const pinned = new Set(sectionRoots);
  const parts: CapturePart[] = [];
  const elements = new Map<CaptureNode, Element>();
  for (const section of fitSections(sectionRoots, deps, pinned)) {
    const partDeps = withPinnedExcluded(deps, section.root, pinned);
    const walked = captureTree(section.root, partDeps, describeElement(partDeps, section.root));
    // fitSections only returns sections within the limit.
    if (!walked.ok) continue;
    parts.push({ name: section.name, root: walked.root, count: walked.count });
    for (const [node, element] of walked.elements) elements.set(node, element);
  }
  return assemble('page', 'page', parts, elements, deps);
}

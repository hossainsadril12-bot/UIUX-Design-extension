import type { StyleLike } from '../types';
import { backgroundUrls, imageInfo, svgTree } from './assets';
import { tagOf } from './identity';
import { keptStyles } from './kept-styles';
import { round2 } from './round';
import { resolveVars, statesFor } from './states';
import type { CaptureDeps, Declarations, PseudoCapture } from './types';
import type { Describe, LookInput } from './walk';

const SVG_NS = 'http://www.w3.org/2000/svg';
const PSEUDOS = ['before', 'after'] as const;
const NO_CONTENT = new Set(['', 'none', 'normal']);

/**
 * Width and height are layout results, so they are kept only where they are part of the design:
 * the root's width (the capture width), SVG, images, placeholders and empty boxes, and any size
 * the readable CSS sets. Everything else sizes itself from its content, as on the page.
 */
export function sizeStyles(
  style: StyleLike,
  input: LookInput,
  declared: { width: boolean; height: boolean },
): Declarations {
  const fixed = input.kind !== 'element' || (!input.hasChildren && !input.hasText);
  const out: Declarations = {};
  const width = style.getPropertyValue('width').trim();
  const height = style.getPropertyValue('height').trim();
  if ((input.isRoot || fixed || declared.width) && width.endsWith('px')) out.width = width;
  if ((fixed || declared.height) && height.endsWith('px')) out.height = height;
  return out;
}

export function describeElement(deps: CaptureDeps, root: Element): Describe {
  const origin = deps.getRect(root);
  const pseudoDefaults = deps.defaults('span', false);
  return (el, input) => {
    const style = deps.getStyle(el);
    const svg = el.namespaceURI === SVG_NS;
    const defaults = deps.defaults(input.kind === 'placeholder' ? 'div' : tagOf(el), svg);
    const styles = { ...keptStyles(style, defaults), ...sizeStyles(style, input, deps.hasDeclaredSize(el)) };

    const pseudo: PseudoCapture[] = [];
    for (const kind of PSEUDOS) {
      const ps = deps.getStyle(el, `::${kind}`);
      const content = ps.getPropertyValue('content').trim();
      if (!NO_CONTENT.has(content)) pseudo.push({ kind, content, styles: keptStyles(ps, pseudoDefaults) });
    }

    const rect = deps.getRect(el);
    const family = input.hasText ? deps.renderedFamily(style.getPropertyValue('font-family')) : '';
    return {
      styles,
      pseudo,
      states: statesFor(el, deps.stateRules, (value) => resolveVars(value, style)),
      geometry: {
        x: round2(rect.x - origin.x),
        y: round2(rect.y - origin.y),
        width: round2(rect.width),
        height: round2(rect.height),
      },
      svg: input.kind === 'svg' ? svgTree(el, deps) : null,
      image: input.kind === 'img' ? imageInfo(el as HTMLImageElement, rect, deps.baseUrl) : null,
      backgroundUrls: backgroundUrls(style.getPropertyValue('background-image').trim(), deps.baseUrl),
      font: family !== '' ? { family, weight: style.getPropertyValue('font-weight').trim() } : null,
    };
  };
}

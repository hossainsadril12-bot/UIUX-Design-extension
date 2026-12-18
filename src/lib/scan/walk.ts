import { collectElement } from './collect';
import type { ElementValues, ScanDeps, ScanEntry, ScanProgress, ScanResult } from './types';

export const SKIPPED_TAGS: ReadonlySet<string> = new Set(['script', 'style', 'template', 'noscript', 'link', 'meta', 'head']);
export const CHUNK_SIZE = 200;

export interface ScanOptions {
  chunkSize?: number;
  onProgress?: (p: ScanProgress) => void;
  isCancelled?: () => boolean;
  yieldToPage?: () => Promise<void>;
}

/** Every element under root (not root itself), document order, entering open shadow roots. */
export function listTargets(root: Element, skip: (el: Element) => boolean): Element[] {
  const out: Element[] = [];
  const visit = (el: Element) => {
    for (const child of Array.from(el.shadowRoot?.children ?? [])) take(child);
    for (const child of Array.from(el.children)) take(child);
  };
  const take = (el: Element) => {
    if (SKIPPED_TAGS.has(el.localName) || skip(el)) return;
    out.push(el);
    visit(el);
  };
  visit(root);
  return out;
}

const parentOf = (el: Element): Element | null =>
  el.parentElement ?? (el.parentNode instanceof ShadowRoot ? el.parentNode.host : null);

const hasValues = (v: ElementValues) =>
  v.colors.length > 0 || v.text !== null || v.spacing.length > 0 || v.radius.length > 0;

export async function runScan(doc: Document, deps: ScanDeps, options: ScanOptions = {}): Promise<ScanResult> {
  const chunkSize = options.chunkSize ?? CHUNK_SIZE;
  const onProgress = options.onProgress ?? (() => {});
  const isCancelled = options.isCancelled ?? (() => false);
  const yieldToPage = options.yieldToPage ?? (() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

  const targets = doc.body ? listTargets(doc.body, deps.skip) : [];
  const total = targets.length;
  const entries: ScanEntry[] = [];
  const hidden = new Set<Element>();
  let done = 0;
  let cancelled = false;
  onProgress({ done, total });

  while (done < total) {
    if (done > 0) {
      await yieldToPage();
      if (isCancelled()) {
        cancelled = true;
        break;
      }
    }
    const end = Math.min(total, done + chunkSize);
    for (; done < end; done++) {
      const el = targets[done]!;
      const parent = parentOf(el);
      if (parent && hidden.has(parent)) {
        hidden.add(el);
        continue;
      }
      const style = deps.style(el);
      if (style.getPropertyValue('display').trim() === 'none') {
        hidden.add(el);
        continue;
      }
      const values = collectElement(el, style, deps.size(el), deps.renderedFamily);
      if (values && hasValues(values)) entries.push({ element: el, values });
    }
    onProgress({ done, total });
  }

  return { entries, done, total, cancelled, finishedAt: Date.now() };
}

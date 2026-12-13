import { captureElement, capturePage } from './build';
import { openCaptureSession } from './dom-deps';
import type { CaptureResult } from './types';

export type CaptureTarget = { scope: 'element'; element: Element } | { scope: 'page'; doc: Document };

/** One capture: opens a session, captures, and always removes the default-style frame. */
export async function runCapture(target: CaptureTarget, host: Element | null): Promise<CaptureResult> {
  const doc = target.scope === 'element' ? target.element.ownerDocument : target.doc;
  const session = await openCaptureSession(doc, host);
  try {
    return target.scope === 'element'
      ? captureElement(target.element, session.deps)
      : { ok: true, capture: capturePage(doc, session.deps) };
  } finally {
    session.dispose();
  }
}

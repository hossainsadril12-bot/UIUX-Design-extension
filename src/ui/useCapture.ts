import { useEffect, useState } from 'react';
import { runCapture, type CaptureTarget } from '../lib/capture/run';
import type { Capture } from '../lib/capture/types';

export type CaptureScope = 'element' | 'page';

export type CaptureState =
  | { status: 'idle' }
  | { status: 'working' }
  | { status: 'done'; capture: Capture }
  | { status: 'too-large'; count: number }
  | { status: 'error' };

/**
 * Element scope: captures the selection a short delay after it (or an edit) changes, so moving
 * through the tree with ↑ / ↓ does not capture every step. Page scope: captures the document each
 * time pageRequest goes up. A result that arrives after the inputs changed is dropped.
 */
export function useCapture(
  scope: CaptureScope,
  selected: Element | null,
  host: HTMLElement,
  editVersion: number,
  pageRequest: number,
  delayMs = 300,
): CaptureState {
  const [state, setState] = useState<CaptureState>({ status: 'idle' });
  // Only the inputs of the current scope can start a capture.
  const element = scope === 'element' ? selected : null;
  const version = scope === 'element' ? editVersion : 0;
  const request = scope === 'page' ? pageRequest : 0;

  useEffect(() => {
    let target: CaptureTarget | null = null;
    if (scope === 'element' && element) target = { scope: 'element', element };
    if (scope === 'page' && request > 0) target = { scope: 'page', doc: host.ownerDocument };
    if (!target) {
      setState({ status: 'idle' });
      return;
    }
    const chosen = target;
    let live = true;
    setState({ status: 'working' });
    const timer = setTimeout(
      () => {
        runCapture(chosen, host).then(
          (result) => {
            if (!live) return;
            setState(result.ok ? { status: 'done', capture: result.capture } : { status: 'too-large', count: result.count });
          },
          () => {
            if (live) setState({ status: 'error' });
          },
        );
      },
      scope === 'element' ? delayMs : 0,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [scope, element, version, request, host, delayMs]);

  return state;
}

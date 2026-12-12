import { useEffect, useRef, type RefObject } from 'react';
import { isTrusted } from '../lib/trust';

/**
 * Calls onDismiss for a trusted pointer press outside `rootRef` while `open`.
 * The panel lives in a closed shadow root, where window and document listeners only see
 * the shadow host in composedPath(). So presses inside the panel are judged by a listener
 * on the shadow root (full path), and presses on the page by a window listener.
 */
export function useDismiss(rootRef: RefObject<HTMLElement | null>, open: boolean, onDismiss: () => void): void {
  const dismiss = useRef(onDismiss);
  dismiss.current = onDismiss;

  useEffect(() => {
    const root = rootRef.current;
    if (!open || !root) return;
    const tree = root.getRootNode();
    const shadowHost = tree instanceof ShadowRoot ? tree.host : null;

    const inTree = (e: Event) => {
      if (isTrusted(e) && !e.composedPath().includes(root)) dismiss.current();
    };
    const onPage = (e: Event) => {
      if (shadowHost && isTrusted(e) && !e.composedPath().includes(shadowHost)) dismiss.current();
    };

    tree.addEventListener('pointerdown', inTree, true);
    if (shadowHost) window.addEventListener('pointerdown', onPage, true);
    return () => {
      tree.removeEventListener('pointerdown', inTree, true);
      if (shadowHost) window.removeEventListener('pointerdown', onPage, true);
    };
  }, [rootRef, open]);
}

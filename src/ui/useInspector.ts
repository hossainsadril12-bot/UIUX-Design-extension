import { useEffect, useState } from 'react';

const BLOCKED_EVENTS = ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'dblclick'] as const;

export interface InspectorState {
  hovered: Element | null;
  selected: Element | null;
  setSelected: (el: Element | null) => void;
}

export function useInspector(host: HTMLElement, active: boolean): InspectorState {
  const [hovered, setHovered] = useState<Element | null>(null);
  const [selected, setSelected] = useState<Element | null>(null);

  useEffect(() => {
    if (!active) {
      setHovered(null);
      return;
    }

    const isOwn = (e: Event) => e.composedPath().includes(host);
    const pageElementAt = (x: number, y: number): Element | null => {
      const el = document.elementFromPoint(x, y);
      return !el || el === host || host.contains(el) ? null : el;
    };

    let frame = 0;
    const onMove = (e: PointerEvent) => {
      cancelAnimationFrame(frame);
      if (isOwn(e)) {
        setHovered(null);
        return;
      }
      const { clientX, clientY } = e;
      frame = requestAnimationFrame(() => setHovered(pageElementAt(clientX, clientY)));
    };

    const block = (e: Event) => {
      if (isOwn(e)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };

    const onClick = (e: MouseEvent) => {
      if (isOwn(e)) return;
      block(e);
      if (e.detail === 0) return; // keyboard-activated click: coordinates are 0,0, not a pointer position
      const el = pageElementAt(e.clientX, e.clientY);
      if (el) setSelected(el);
    };

    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('click', onClick, true);
    for (const type of BLOCKED_EVENTS) window.addEventListener(type, block, true);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('click', onClick, true);
      for (const type of BLOCKED_EVENTS) window.removeEventListener(type, block, true);
    };
  }, [active, host]);

  return { hovered, selected, setSelected };
}

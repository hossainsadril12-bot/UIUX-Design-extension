import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

export interface Point {
  x: number;
  y: number;
}

export function clampPosition(
  pos: Point,
  size: { width: number; height: number },
  viewport: { width: number; height: number },
  margin = 8,
): Point {
  const maxX = Math.max(margin, viewport.width - size.width - margin);
  const maxY = Math.max(margin, viewport.height - size.height - margin);
  return {
    x: Math.min(Math.max(margin, pos.x), maxX),
    y: Math.min(Math.max(margin, pos.y), maxY),
  };
}

export function useDraggable(initial: Point) {
  const [position, setPosition] = useState<Point>(initial);
  const ref = useRef<HTMLDivElement | null>(null);
  const drag = useRef<{ dx: number; dy: number } | null>(null);

  const clampToViewport = (pos: Point): Point => {
    const rect = ref.current?.getBoundingClientRect();
    const size = rect ? { width: rect.width, height: rect.height } : { width: 0, height: 0 };
    return clampPosition(pos, size, { width: window.innerWidth, height: window.innerHeight });
  };

  useEffect(() => {
    const onResize = () => setPosition((p) => clampToViewport(p));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const onPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.button !== 0 || (e.target as Element).closest('button')) return;
    drag.current = { dx: e.clientX - position.x, dy: e.clientY - position.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    if (!drag.current) return;
    setPosition(clampToViewport({ x: e.clientX - drag.current.dx, y: e.clientY - drag.current.dy }));
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLElement>) => {
    drag.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  return { ref, position, handleProps: { onPointerDown, onPointerMove, onPointerUp } };
}

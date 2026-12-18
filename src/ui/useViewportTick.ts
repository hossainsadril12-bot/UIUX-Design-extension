import { useEffect, useState } from 'react';

export function useViewportTick(enabled: boolean): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let frame = 0;
    const bump = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setTick((t) => t + 1));
    };
    window.addEventListener('scroll', bump, true);
    window.addEventListener('resize', bump);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', bump, true);
      window.removeEventListener('resize', bump);
    };
  }, [enabled]);
  return tick;
}

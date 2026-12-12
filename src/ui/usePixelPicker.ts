import { useCallback, useEffect, useRef, useState } from 'react';
import { captureTabPixel, hasEyeDropper, nextFrames, pickWithEyeDropper } from '../lib/pixel-pick';
import type { RGBA } from '../lib/types';

export type PickerMode = 'idle' | 'awaiting-click' | 'capturing';

export function usePixelPicker() {
  const [picked, setPicked] = useState<RGBA | null>(null);
  const [mode, setMode] = useState<PickerMode>('idle');
  // Set while a caller (the colour drawer) awaits a colour from pickColor; its result goes
  // to that caller instead of the Pick a pixel section.
  const waiter = useRef<((color: RGBA | null) => void) | null>(null);

  const settle = (color: RGBA | null): boolean => {
    const resolve = waiter.current;
    waiter.current = null;
    resolve?.(color);
    return resolve !== null;
  };

  useEffect(() => () => void settle(null), []);

  const start = useCallback(async () => {
    settle(null);
    if (hasEyeDropper()) {
      const color = await pickWithEyeDropper();
      if (color) setPicked(color);
      return;
    }
    setMode('awaiting-click');
  }, []);

  /** EyeDropper where the browser has it; otherwise the Phase 1 screenshot pixel pick. */
  const pickColor = useCallback((): Promise<RGBA | null> => {
    if (hasEyeDropper()) return pickWithEyeDropper();
    settle(null);
    return new Promise((resolve) => {
      waiter.current = resolve;
      setMode('awaiting-click');
    });
  }, []);

  const sampleAt = useCallback(async (x: number, y: number) => {
    setMode('capturing');
    await nextFrames(2); // let the hidden UI paint before the screenshot
    let color: RGBA | null = null;
    try {
      color = await captureTabPixel(x, y);
    } finally {
      if (!settle(color) && color) setPicked(color);
      setMode('idle');
    }
  }, []);

  const cancel = useCallback(() => {
    settle(null);
    setMode('idle');
  }, []);

  /** Cancels only a pending pickColor (its caller went away); a Pick a pixel run is left alone. */
  const cancelPickColor = useCallback(() => {
    if (settle(null)) setMode('idle');
  }, []);

  return { picked, mode, start, pickColor, sampleAt, cancel, cancelPickColor };
}

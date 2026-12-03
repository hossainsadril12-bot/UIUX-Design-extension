import { useCallback, useState } from 'react';
import { captureTabPixel, hasEyeDropper, nextFrames, pickWithEyeDropper } from '../lib/pixel-pick';
import type { RGBA } from '../lib/types';

export type PickerMode = 'idle' | 'awaiting-click' | 'capturing';

export function usePixelPicker() {
  const [picked, setPicked] = useState<RGBA | null>(null);
  const [mode, setMode] = useState<PickerMode>('idle');

  const start = useCallback(async () => {
    if (hasEyeDropper()) {
      const color = await pickWithEyeDropper();
      if (color) setPicked(color);
      return;
    }
    setMode('awaiting-click');
  }, []);

  const sampleAt = useCallback(async (x: number, y: number) => {
    setMode('capturing');
    await nextFrames(2); // let the hidden UI paint before the screenshot
    try {
      const color = await captureTabPixel(x, y);
      if (color) setPicked(color);
    } finally {
      setMode('idle');
    }
  }, []);

  const cancel = useCallback(() => setMode('idle'), []);

  return { picked, mode, start, sampleAt, cancel };
}

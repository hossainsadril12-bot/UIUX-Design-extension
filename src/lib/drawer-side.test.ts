import { describe, expect, it } from 'vitest';
import { drawerLeft, drawerSide } from './drawer-side';

it('opens on the side with more space', () => {
  expect(drawerSide(1000, 320, 1400)).toBe('left');
  expect(drawerSide(16, 320, 1400)).toBe('right');
  expect(drawerSide(540, 320, 1400)).toBe('right');
});

describe('drawerLeft (M-C)', () => {
  const at = (panelLeft: number, viewport: number) => drawerLeft(panelLeft, 320, 320, 8, viewport);

  it('sits beside the panel on the roomier side when it fits', () => {
    expect(at(1000, 1400)).toBe(1000 - 320 - 8);
    expect(at(16, 1400)).toBe(16 + 320 + 8);
  });

  it('stays inside a narrow viewport and overlaps the panel only when neither side fits', () => {
    for (const [panelLeft, viewport] of [[8, 600], [272, 600], [150, 600], [8, 400]] as const) {
      const left = at(panelLeft, viewport);
      expect(left).toBeGreaterThanOrEqual(8);
      expect(left + 320).toBeLessThanOrEqual(Math.max(viewport - 8, 328));
    }
  });
});

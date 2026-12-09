import { expect, it } from 'vitest';
import { drawerSide } from './drawer-side';

it('opens on the side with more space', () => {
  expect(drawerSide(1000, 320, 1400)).toBe('left');
  expect(drawerSide(16, 320, 1400)).toBe('right');
  expect(drawerSide(540, 320, 1400)).toBe('right');
});

import { describe, expect, it } from 'vitest';
import { clampPosition } from './useDraggable';

const size = { width: 320, height: 400 };
const viewport = { width: 1280, height: 800 };

describe('clampPosition', () => {
  it('keeps a position inside the viewport', () => {
    expect(clampPosition({ x: 100, y: 100 }, size, viewport)).toEqual({ x: 100, y: 100 });
  });
  it('clamps to the left/top margin', () => {
    expect(clampPosition({ x: -50, y: -20 }, size, viewport)).toEqual({ x: 8, y: 8 });
  });
  it('clamps to the right/bottom edge', () => {
    expect(clampPosition({ x: 5000, y: 5000 }, size, viewport)).toEqual({ x: 952, y: 392 });
  });
  it('pins to the margin when the panel is larger than the viewport', () => {
    expect(clampPosition({ x: 50, y: 50 }, { width: 2000, height: 2000 }, viewport)).toEqual({
      x: 8,
      y: 8,
    });
  });
});

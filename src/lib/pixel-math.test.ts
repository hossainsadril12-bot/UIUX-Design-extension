import { describe, expect, it } from 'vitest';
import { capturePoint } from './pixel-math';

describe('capturePoint', () => {
  it('scales client coordinates to screenshot pixels', () => {
    expect(capturePoint(100.6, 50.2, 2560, 1280)).toEqual({ x: 201, y: 100 });
  });
  it('uses scale 1 when the viewport width is unknown', () => {
    expect(capturePoint(10.7, 20.2, 800, 0)).toEqual({ x: 10, y: 20 });
  });
});

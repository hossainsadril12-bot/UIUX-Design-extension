import { describe, expect, it } from 'vitest';
import { COLOR_FORMATS, isColorFormat } from './color-format';

describe('colour format', () => {
  it('lists the four formats in tab order and validates values', () => {
    expect(COLOR_FORMATS).toEqual(['hex', 'rgb', 'hsl', 'oklch']);
    expect(isColorFormat('oklch')).toBe(true);
    expect(isColorFormat('HEX')).toBe(false);
    expect(isColorFormat(42)).toBe(false);
  });
});

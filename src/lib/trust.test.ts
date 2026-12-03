import { describe, expect, it } from 'vitest';
import { isTrusted } from './trust';

describe('isTrusted', () => {
  it('rejects a synthetic click', () => {
    expect(isTrusted(new MouseEvent('click'))).toBe(false);
  });

  it('rejects a synthetic keydown', () => {
    expect(isTrusted(new KeyboardEvent('keydown'))).toBe(false);
  });

  it('accepts an event whose isTrusted is true (positive control)', () => {
    expect(isTrusted({ isTrusted: true } as Event)).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';
import { DEFAULT_MERGE_DELTA_E, isMergeDeltaE } from './merge-delta';

describe('isMergeDeltaE', () => {
  it('accepts 0–10 in steps of 0.5 only', () => {
    expect(DEFAULT_MERGE_DELTA_E).toBe(2);
    for (const ok of [0, 0.5, 2, 10]) expect(isMergeDeltaE(ok)).toBe(true);
    for (const bad of [-0.5, 10.5, 1.25, Number.NaN, '2', null]) expect(isMergeDeltaE(bad)).toBe(false);
  });
});

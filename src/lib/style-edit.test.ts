import { describe, expect, it } from 'vitest';
import { allowsNegative, clampSpacing, nudge, parseLength, SPACING_PROPS } from './style-edit';

describe('parseLength', () => {
  it('reads bare numbers and px as px', () => {
    expect(parseLength('12', 16)).toBe(12);
    expect(parseLength(' 12.5px ', 16)).toBe(12.5);
    expect(parseLength('12PX', 16)).toBe(12);
    expect(parseLength('.5', 16)).toBe(0.5);
  });
  it('converts rem with the page root font size', () => {
    expect(parseLength('1.5rem', 16)).toBe(24);
    expect(parseLength('2rem', 10)).toBe(20);
  });
  it('accepts negative numbers (clamping is separate)', () => {
    expect(parseLength('-8', 16)).toBe(-8);
  });
  it('rejects anything else', () => {
    for (const bad of ['', 'abc', '12em', '12 px px', '1e3', 'calc(1px)', '12;color:red', '--1']) {
      expect(parseLength(bad, 16)).toBeNull();
    }
  });
});

describe('clampSpacing and allowsNegative', () => {
  it('allows negative values for margin only', () => {
    expect(allowsNegative('margin-left')).toBe(true);
    expect(allowsNegative('padding-left')).toBe(false);
    expect(allowsNegative('row-gap')).toBe(false);
    expect(clampSpacing('margin-top', -8)).toBe(-8);
    expect(clampSpacing('padding-top', -8)).toBe(0);
    expect(clampSpacing('column-gap', -1)).toBe(0);
  });
  it('rounds to 2 decimals', () => {
    expect(clampSpacing('padding-top', 1.23456)).toBe(1.23);
  });
});

describe('nudge', () => {
  it('steps 1px, or 10px with shift', () => {
    expect(nudge(12, 1, false)).toBe(13);
    expect(nudge(12, -1, false)).toBe(11);
    expect(nudge(12, 1, true)).toBe(22);
    expect(nudge(12, -1, true)).toBe(2);
  });
});

it('lists the ten spacing properties', () => {
  expect(SPACING_PROPS).toHaveLength(10);
});

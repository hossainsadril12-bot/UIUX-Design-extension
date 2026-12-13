import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeStyle } from '../test-utils';
import type { StyleLike } from '../types';
import { createDefaultStyles, openDefaultFrame } from './default-styles';

const frames = () => Array.from(document.documentElement.children).filter((c) => c.localName === 'iframe');

describe('createDefaultStyles', () => {
  it('reads each tag once and keys SVG tags apart from HTML tags', () => {
    const styleFor = vi.fn(
      (tag: string, svg: boolean): StyleLike => fakeStyle({ display: !svg && tag === 'div' ? 'block' : 'inline' }),
    );
    const defaults = createDefaultStyles({ styleFor });
    expect(defaults('DIV', false).getPropertyValue('display')).toBe('block');
    defaults('div', false);
    defaults('a', true);
    defaults('a', false);
    defaults('linearGradient', true);
    expect(styleFor.mock.calls).toEqual([
      ['div', false],
      ['a', true],
      ['a', false],
      ['linearGradient', true],
    ]);
  });

  it('keeps the values read at first use', () => {
    const live: Record<string, string> = { display: 'block' };
    const defaults = createDefaultStyles({ styleFor: () => ({ getPropertyValue: (p) => live[p] ?? '' }) });
    defaults('p', false);
    live.display = 'flex';
    expect(defaults('p', false).getPropertyValue('display')).toBe('block');
  });
});

describe('openDefaultFrame', () => {
  afterEach(() => frames().forEach((f) => f.remove()));

  it('adds a hidden, sandboxed frame outside <body>, reads defaults from it, and removes it on dispose', async () => {
    const frame = await openDefaultFrame(document);
    const [iframe] = frames();
    expect(iframe?.getAttribute('aria-hidden')).toBe('true');
    expect(iframe?.getAttribute('sandbox')).toBe('allow-same-origin');
    expect(iframe?.getAttribute('srcdoc')).toContain('<!DOCTYPE html>');
    expect(document.body.contains(iframe ?? null)).toBe(false);
    expect(frame.styleFor('div', false).getPropertyValue('display')).toBe('block');
    expect(frame.styleFor('circle', true)).toBeTruthy();
    frame.dispose();
    expect(frames()).toHaveLength(0);
  });
});

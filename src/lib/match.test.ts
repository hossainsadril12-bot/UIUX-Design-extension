// src/lib/match.test.ts
import { afterEach, describe, expect, it } from 'vitest';
import { classKey, findSameStyle, textStyleKey } from './match';
import { fakeStyle } from './test-utils';
import type { StyleLike } from './types';

const H1 = { 'font-family': 'Inter,  sans-serif', 'font-size': '40px', 'font-weight': '700', 'line-height': '48px', 'letter-spacing': 'normal' };
const BODY = { ...H1, 'font-size': '16px', 'font-weight': '400', 'line-height': '24px' };

const styles = new Map<Element, StyleLike>();
const getStyle = (el: Element) => styles.get(el) ?? fakeStyle({});
const add = (html: string, style: Record<string, string> = {}) => {
  const wrap = document.createElement('div');
  wrap.innerHTML = html;
  const el = wrap.firstElementChild!;
  document.body.appendChild(el);
  styles.set(el, fakeStyle(style));
  return el;
};

afterEach(() => {
  document.body.innerHTML = '';
  styles.clear();
});

describe('keys', () => {
  it('textStyleKey ignores family case and spacing', () => {
    expect(textStyleKey(fakeStyle(H1))).toBe(textStyleKey(fakeStyle({ ...H1, 'font-family': 'inter, sans-serif' })));
    expect(textStyleKey(fakeStyle(H1))).not.toBe(textStyleKey(fakeStyle(BODY)));
  });
  it('classKey sorts classes', () => {
    const el = add('<button class="b a">x</button>');
    expect(classKey(el)).toBe('button.a.b');
    expect(classKey(add('<p>x</p>'))).toBe('p');
  });
});

describe('findSameStyle', () => {
  it('text: same text style, direct text only, selected first', () => {
    const a = add('<h1>A</h1>', H1);
    const b = add('<div>B</div>', H1);
    add('<p>C</p>', BODY);
    const wrapper = add('<section><span></span></section>', H1);
    const c = add('<h2>D</h2>', H1);
    expect(findSameStyle(c, 'text', { exclude: null, getStyle })).toEqual([c, a, b]);
    expect(findSameStyle(c, 'text', { exclude: null, getStyle })).not.toContain(wrapper);
  });

  it('box: same tag and class list', () => {
    const a = add('<button class="btn primary">A</button>');
    const b = add('<button class="primary btn">B</button>');
    add('<button class="btn">C</button>');
    add('<a class="btn primary">D</a>');
    expect(findSameStyle(b, 'box', { exclude: null, getStyle })).toEqual([b, a]);
  });

  it('skips the excluded host and its subtree', () => {
    const a = add('<h1>A</h1>', H1);
    const host = add('<div><h1>in panel</h1></div>');
    styles.set(host.firstElementChild!, fakeStyle(H1));
    expect(findSameStyle(a, 'text', { exclude: host, getStyle })).toEqual([a]);
    expect(findSameStyle(a, 'box', { exclude: host, getStyle })).toEqual([a]);
  });

  it('stops at the limit', () => {
    const els = [1, 2, 3, 4].map(() => add('<h1>x</h1>', H1));
    expect(findSameStyle(els[3]!, 'text', { exclude: null, getStyle, limit: 2 })).toHaveLength(2);
  });
});

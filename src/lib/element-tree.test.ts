import { beforeEach, describe, expect, it } from 'vitest';
import {
  elementLabel,
  getBreadcrumb,
  getChildTarget,
  getParentTarget,
  hasDirectText,
  hasVisibleText,
  isInvisibleWrapper,
} from './element-tree';
import { fakeStyle } from './test-utils';

const getStyle = (el: Element) =>
  fakeStyle(el.hasAttribute('data-padded') ? { 'padding-top': '8px' } : {});

const make = (html: string): Element => {
  const holder = document.createElement('div');
  holder.innerHTML = html;
  return holder.firstElementChild!;
};

describe('isInvisibleWrapper', () => {
  it('is true for a plain div around an element', () => {
    expect(isInvisibleWrapper(make('<div><span>x</span></div>'), fakeStyle({}))).toBe(true);
  });
  it('is false when the element has direct text', () => {
    expect(isInvisibleWrapper(make('<div>hi <span>x</span></div>'), fakeStyle({}))).toBe(false);
  });
  it('is false for a leaf element', () => {
    expect(isInvisibleWrapper(make('<div></div>'), fakeStyle({}))).toBe(false);
  });
  it('is false with padding, border, background, image or shadow', () => {
    const el = make('<div><span>x</span></div>');
    expect(isInvisibleWrapper(el, fakeStyle({ 'padding-left': '4px' }))).toBe(false);
    expect(isInvisibleWrapper(el, fakeStyle({ 'border-top-width': '1px' }))).toBe(false);
    expect(isInvisibleWrapper(el, fakeStyle({ 'background-color': 'rgb(255, 255, 255)' }))).toBe(false);
    expect(isInvisibleWrapper(el, fakeStyle({ 'background-image': 'linear-gradient(red, blue)' }))).toBe(false);
    expect(isInvisibleWrapper(el, fakeStyle({ 'box-shadow': 'rgb(0, 0, 0) 0px 1px 2px 0px' }))).toBe(false);
  });
  it('treats rgba(0, 0, 0, 0) as transparent', () => {
    const el = make('<div><span>x</span></div>');
    expect(isInvisibleWrapper(el, fakeStyle({ 'background-color': 'rgba(0, 0, 0, 0)' }))).toBe(true);
  });
  it('ignores script and style children', () => {
    expect(isInvisibleWrapper(make('<div><style></style></div>'), fakeStyle({}))).toBe(false);
  });
});

describe('tree moves', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <main id="main" data-padded>
        <div id="w1"><div id="w2"><button id="btn" class="btn primary large">Buy</button></div></div>
      </main>`;
  });

  it('moves to the parent and skips wrappers', () => {
    expect(getParentTarget(document.getElementById('btn')!, getStyle)?.id).toBe('main');
  });
  it('moves from a top-level element to body, then stops', () => {
    expect(getParentTarget(document.getElementById('main')!, getStyle)).toBe(document.body);
    expect(getParentTarget(document.body, getStyle)).toBeNull();
  });
  it('moves to the first child and skips wrappers', () => {
    expect(getChildTarget(document.getElementById('main')!, getStyle)?.id).toBe('btn');
    expect(getChildTarget(document.getElementById('btn')!, getStyle)).toBeNull();
  });
  it('builds a breadcrumb from body', () => {
    const labels = getBreadcrumb(document.getElementById('btn')!).map((c) => c.label);
    expect(labels).toEqual(['body', 'main#main', 'div#w1', 'div#w2', 'button#btn']);
  });
});

describe('labels and text', () => {
  it('labels with up to two classes', () => {
    expect(elementLabel(make('<span class="a b c"></span>'))).toBe('span.a.b');
    expect(elementLabel(make('<p></p>'))).toBe('p');
  });
  it('detects direct text', () => {
    expect(hasDirectText(make('<p>Hello</p>'))).toBe(true);
    expect(hasDirectText(make('<p>  <b>x</b> </p>'))).toBe(false);
  });
  it('detects visible text in descendants, ignoring code and blank text (M8)', () => {
    expect(hasVisibleText(make('<a><span>Go</span></a>'))).toBe(true);
    expect(hasVisibleText(make('<p>Hello</p>'))).toBe(true);
    expect(hasVisibleText(make('<div> <span> </span><script>x()</script><style>p{}</style></div>'))).toBe(false);
  });
});

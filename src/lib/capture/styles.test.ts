import { afterEach, describe, expect, it } from 'vitest';
import { fakeStyle } from '../test-utils';
import { describeElement, sizeStyles } from './styles';
import { testDeps } from './test-deps';
import { captureTree } from './walk';

const byId = (id: string) => document.getElementById(id)!;
const page = `
<div id="root" data-rect="100,50,320,200" data-style="display: flex; color: rgb(26, 26, 26); width: 320px; height: 200px; background-image: url(img/bg.png)">
  <span id="empty" data-rect="110.123,60,40,40" data-style="width: 40px; height: 40px; background-color: rgb(255, 0, 0)"></span>
  <p id="text" data-rect="160,60,200,20" data-style="width: 200px; height: 20px; font-family: Inter, sans-serif; font-weight: 600; --x: blue" data-before='content: "★"; color: rgb(255, 0, 0)' data-after="content: none">Hi</p>
  <img id="pic" src="/a.png" data-rect="100,100,80,60" data-style="width: 80px; height: 60px">
  <canvas id="cv" data-rect="100,150,300,150" data-style="display: inline; width: 300px; height: 150px"></canvas>
</div>`;

afterEach(() => {
  document.body.innerHTML = '';
});

describe('describeElement', () => {
  it('keeps styles that differ from defaults, the root width, and the size of empty boxes', () => {
    document.body.innerHTML = page;
    const look = describeElement(testDeps(), byId('root'));
    const root = look(byId('root'), { kind: 'element', isRoot: true, hasChildren: true, hasText: false });
    expect(root.styles).toEqual({
      display: 'flex',
      color: 'rgb(26, 26, 26)',
      'background-image': 'url(img/bg.png)',
      width: '320px',
    });
    expect(root.geometry).toEqual({ x: 0, y: 0, width: 320, height: 200 });
    expect(root.backgroundUrls).toEqual([new URL('img/bg.png', document.baseURI).href]);
    const empty = look(byId('empty'), { kind: 'element', isRoot: false, hasChildren: false, hasText: false });
    expect(empty.styles).toEqual({ 'background-color': 'rgb(255, 0, 0)', width: '40px', height: '40px' });
    expect(empty.geometry).toEqual({ x: 10.12, y: 10, width: 40, height: 40 });
  });

  it('records pseudo-elements with content, the font of text, declared sizes and resolved states', () => {
    document.body.innerHTML = page;
    const deps = testDeps({
      hasDeclaredSize: (el) => ({ width: el.id === 'text', height: false }),
      stateRules: [{ state: 'hover', base: '#text', declarations: { color: 'var(--x, red)' } }],
    });
    const text = describeElement(deps, byId('root'))(byId('text'), {
      kind: 'element',
      isRoot: false,
      hasChildren: false,
      hasText: true,
    });
    expect(text.styles).toEqual({ 'font-family': 'Inter, sans-serif', 'font-weight': '600', width: '200px' });
    expect(text.pseudo).toEqual([{ kind: 'before', content: '"★"', styles: { color: 'rgb(255, 0, 0)' } }]);
    expect(text.font).toEqual({ family: 'Inter', weight: '600' });
    expect(text.states).toEqual({ hover: { color: 'blue' } });
  });

  it('records images and compares placeholders with a div', () => {
    document.body.innerHTML = page;
    const deps = testDeps({ defaults: (tag) => fakeStyle({ display: tag === 'canvas' ? 'inline' : 'block' }) });
    const look = describeElement(deps, byId('root'));
    const pic = look(byId('pic'), { kind: 'img', isRoot: false, hasChildren: false, hasText: false });
    expect(pic.image).toEqual({
      src: new URL('/a.png', document.baseURI).href,
      naturalWidth: 0,
      naturalHeight: 0,
      width: 80,
      height: 60,
    });
    expect(pic.styles).toEqual({ width: '80px', height: '60px' });
    const cv = look(byId('cv'), { kind: 'placeholder', isRoot: false, hasChildren: false, hasText: false });
    expect(cv.styles).toEqual({ display: 'inline', width: '300px', height: '150px' });
  });

  it('works as the describe function of captureTree', () => {
    document.body.innerHTML = page;
    const deps = testDeps();
    const result = captureTree(byId('root'), deps, describeElement(deps, byId('root')));
    if (!result.ok) throw new Error('expected a capture');
    expect(result.count).toBe(5);
    expect(result.root.styles.width).toBe('320px');
    expect(result.root.styles.height).toBeUndefined();
  });
});

describe('sizeStyles', () => {
  it('keeps px sizes only', () => {
    const style = fakeStyle({ width: 'auto', height: '20px' });
    const input = { kind: 'element' as const, isRoot: false, hasChildren: false, hasText: false };
    expect(sizeStyles(style, input, { width: true, height: false })).toEqual({ height: '20px' });
  });

  it('leaves content-sized elements alone', () => {
    const style = fakeStyle({ width: '200px', height: '20px' });
    const input = { kind: 'element' as const, isRoot: false, hasChildren: true, hasText: true };
    expect(sizeStyles(style, input, { width: false, height: false })).toEqual({});
  });
});

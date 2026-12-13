import { afterEach, describe, expect, it } from 'vitest';
import { fakeStyle } from '../test-utils';
import { backgroundUrls, svgTree } from './assets';
import { testDeps } from './test-deps';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('backgroundUrls', () => {
  it('returns the absolute url() values of a background-image', () => {
    expect(backgroundUrls('linear-gradient(red, blue), url("img/bg.png")', 'https://example.com/page/')).toEqual([
      'https://example.com/page/img/bg.png',
    ]);
    expect(backgroundUrls('none', 'https://example.com/')).toEqual([]);
    expect(backgroundUrls('url(javascript:alert(1))', 'https://example.com/')).toEqual([]);
  });
});

describe('svgTree', () => {
  it('copies an inline SVG as data without scripts, handlers or script links, with computed paints on inner shapes', () => {
    document.body.innerHTML =
      '<svg id="icon" viewBox="0 0 24 24" class="i" style="color: red" onclick="x()"><path d="M0 0h24" class="p"></path><a href="javascript:alert(1)"><text>Hi  there</text></a><use href="#a"></use><use href="sprite.svg#b"></use><foreignObject><p>html</p></foreignObject></svg>';
    // happy-dom's parser swallows everything after an inline <script> in SVG, so add it through the DOM.
    const script = document.createElementNS('http://www.w3.org/2000/svg', 'script');
    script.textContent = 'alert(1)';
    document.getElementById('icon')!.insertBefore(script, document.querySelector('#icon a'));
    const base = testDeps();
    const deps = testDeps({
      getStyle: (el, pseudo) => (el.localName === 'path' ? fakeStyle({ fill: 'rgb(255, 0, 0)' }) : base.getStyle(el, pseudo)),
    });
    expect(svgTree(document.getElementById('icon')!, deps)).toEqual({
      tag: 'svg',
      attrs: [
        ['id', 'icon'],
        ['viewBox', '0 0 24 24'],
      ],
      children: [
        { tag: 'path', attrs: [['d', 'M0 0h24'], ['fill', 'rgb(255, 0, 0)']], children: [] },
        { tag: 'a', attrs: [], children: [{ tag: 'text', attrs: [], children: ['Hi there'] }] },
        { tag: 'use', attrs: [['href', '#a']], children: [] },
        { tag: 'use', attrs: [['href', new URL('sprite.svg#b', document.baseURI).href]], children: [] },
      ],
    });
  });

  it('does not overwrite a paint attribute the element already has', () => {
    document.body.innerHTML = '<svg id="s"><circle r="2" fill="currentColor"></circle></svg>';
    const deps = testDeps({ getStyle: () => fakeStyle({ fill: 'rgb(1, 2, 3)' }) });
    expect(svgTree(document.getElementById('s')!, deps).children).toEqual([
      { tag: 'circle', attrs: [['r', '2'], ['fill', 'currentColor']], children: [] },
    ]);
  });
});

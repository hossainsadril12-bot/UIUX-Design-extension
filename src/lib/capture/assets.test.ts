import { afterEach, describe, expect, it } from 'vitest';
import { fakeStyle } from '../test-utils';
import { backgroundUrls, SVG_MAX_DEPTH, svgTree } from './assets';
import type { SvgNode } from './types';
import { svgMarkup } from '../codegen/html';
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

describe('svgTree hostile content (final review, Important 1)', () => {
  const NS = 'http://www.w3.org/2000/svg';
  const make = (tag: string, attrs: Record<string, string> = {}, ns = NS) => {
    const el = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    return el;
  };
  const html = (svg: Element) => svgMarkup(svgTree(svg, testDeps()), 'c1');

  it('drops a link whose upper-case HREF is a script URL', () => {
    const svg = make('svg');
    svg.appendChild(make('a', { HREF: 'javascript:alert(1)' }));
    const out = html(svg);
    expect(out).not.toMatch(/javascript:/i);
    expect(out).not.toMatch(/href/i);
  });

  it('does not keep an iframe inside <title> (HTML parsing leaves SVG there)', () => {
    const svg = make('svg');
    const title = svg.appendChild(make('title'));
    title.appendChild(make('iframe', { src: 'javascript:alert(2)', srcdoc: '<script>alert(3)</script>' }));
    title.appendChild(document.createTextNode('Logo'));
    const out = html(svg);
    expect(out).not.toMatch(/iframe|srcdoc|javascript:|<script/i);
    expect(out).toContain('<title>Logo</title>');
  });

  it('drops HTML-only element names such as <p>', () => {
    const svg = make('svg');
    svg.appendChild(make('p'));
    svg.appendChild(make('img', { src: 'x' }));
    expect(html(svg)).not.toMatch(/<p|<img/);
  });

  it('drops an iframe with srcdoc placed directly in the SVG, and any HTML-namespace child', () => {
    const svg = make('svg');
    svg.appendChild(make('iframe', { srcdoc: '<script>alert(4)</script>' }));
    svg.appendChild(make('div', {}, 'http://www.w3.org/1999/xhtml'));
    const out = html(svg);
    expect(out).not.toMatch(/iframe|srcdoc|<script|<div/i);
  });

  it('drops an upper-case STYLE attribute', () => {
    const svg = make('svg');
    svg.appendChild(make('path', { STYLE: 'position:fixed;inset:0', d: 'M0 0' }));
    const out = html(svg);
    expect(out).not.toMatch(/style/i);
    expect(out).toContain('d="M0 0"');
  });

  it('drops srcdoc and script URLs from any URL-bearing attribute, and animations that target href', () => {
    const svg = make('svg');
    svg.appendChild(make('image', { SRC: 'javascript:alert(1)', 'xlink:HREF': 'vbscript:x', action: 'javascript:1', data: 'javascript:1' }));
    svg.appendChild(make('set', { attributeName: 'HREF', to: 'javascript:alert(5)' }));
    svg.appendChild(make('animate', { attributeName: 'xlink:href', values: 'javascript:alert(6)' }));
    const a = svg.appendChild(make('a', { href: 'https://ok.example/x' }));
    a.appendChild(make('animate', { attributeName: 'fill', values: 'red;blue' }));
    const out = html(svg);
    expect(out).not.toMatch(/javascript:|vbscript:|<set|attributeName="HREF"|xlink:href/i);
    expect(out).toContain('href="https://ok.example/x"');
    expect(out).toContain('attributeName="fill"');
  });

  it('cuts an SVG nested deeper than the bound without throwing', () => {
    const svg = make('svg');
    let parent: Element = svg;
    for (let i = 0; i < 100; i += 1) parent = parent.appendChild(make('g'));
    let depth = 0;
    let node: SvgNode | string | undefined = svgTree(svg, testDeps());
    while (typeof node === 'object') {
      depth += 1;
      node = node.children[0];
    }
    expect(depth).toBe(SVG_MAX_DEPTH + 1);
  });

  it('drops a set element whose ATTRIBUTENAME is upper case (round 2 B)', () => {
    const svg = make('svg');
    const a = svg.appendChild(make('a', { href: '#x' }));
    a.appendChild(make('set', { ATTRIBUTENAME: 'href', to: 'javascript:alert(5)' }));
    a.appendChild(make('animate', { AttributeName: 'XLINK:HREF', values: 'javascript:alert(6)' }));
    const out = html(svg);
    expect(out).not.toMatch(/<set|<animate|javascript:/i);
    expect(out).toContain('href="#x"');
  });

  it('keeps ordinary icon elements', () => {
    const svg = make('svg');
    const defs = svg.appendChild(make('defs'));
    defs.appendChild(make('linearGradient', { id: 'g' })).appendChild(make('stop', { offset: '0' }));
    for (const t of ['g', 'circle', 'rect', 'path', 'use', 'clipPath', 'feGaussianBlur']) svg.appendChild(make(t));
    const out = html(svg);
    for (const t of ['<defs', '<linearGradient', '<stop', '<g', '<circle', '<rect', '<path', '<use', '<clipPath', '<feGaussianBlur']) {
      expect(out).toContain(t);
    }
  });
});

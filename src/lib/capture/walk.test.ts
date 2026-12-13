import { beforeEach, describe, expect, it, vi } from 'vitest';
import { jsxTree } from '../codegen/jsx';
import { renderHtmlTree } from '../codegen/html';
import { testDeps } from './test-deps';
import type { CaptureDeps, CaptureNode } from './types';
import { captureTree, countElements, type Describe, type Look } from './walk';

const blank: Look = {
  styles: {},
  pseudo: [],
  states: {},
  geometry: { x: 0, y: 0, width: 0, height: 0 },
  svg: null,
  image: null,
  backgroundUrls: [],
  font: null,
};
const stub: Describe = () => ({ ...blank });
const byId = (id: string) => document.getElementById(id)!;
const abs = (path: string) => new URL(path, document.baseURI).href;
const kids = (node: CaptureNode) => node.children.map((c) => (c.type === 'text' ? `"${c.text}"` : c.node.tag));
const childNodes = (node: CaptureNode) => node.children.flatMap((c) => (c.type === 'element' ? [c.node] : []));

function capture(id: string, deps: CaptureDeps = testDeps(), describe: Describe = stub, limit?: number) {
  const result = captureTree(byId(id), deps, describe, limit);
  if (!result.ok) throw new Error(`expected a capture, got ${result.count} elements`);
  return result;
}

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('captureTree', () => {
  it('records tag, collapsed text and kept attributes with absolute URLs', () => {
    document.body.innerHTML = `<article id="root"><h2 title="T">  Hello
      world </h2><a href="/go" onclick="x()" data-x="1" aria-label="Go now">Go</a><a href="javascript:alert(1)">Bad</a><img src="/a.png" alt="A" width="10"><input type="email" placeholder="you@example.com"></article>`;
    const { root } = capture('root');
    expect(root.tag).toBe('article');
    expect(kids(root)).toEqual(['h2', 'a', 'a', 'img', 'input']);
    const [h2, go, bad, img, input] = childNodes(root);
    expect(h2?.text).toBe('Hello world');
    expect(h2?.attrs).toEqual([['title', 'T']]);
    expect(go?.attrs).toEqual([
      ['href', abs('/go')],
      ['aria-label', 'Go now'],
    ]);
    expect(bad?.attrs).toEqual([]);
    expect(img?.kind).toBe('img');
    expect(img?.attrs).toEqual([
      ['alt', 'A'],
      ['src', abs('/a.png')],
    ]);
    expect(input?.attrs).toEqual([
      ['type', 'email'],
      ['placeholder', 'you@example.com'],
    ]);
  });

  it('skips script, style, template, noscript, hidden and excluded elements', () => {
    document.body.innerHTML =
      '<div id="root"><p>keep</p><script>x()</script><style>p{}</style><template><p>t</p></template><noscript>n</noscript><p data-style="display: none">hidden</p><aside id="own"><p>panel</p></aside></div>';
    const deps = testDeps({ isExcluded: (el) => el.id === 'own' });
    const { root, count } = capture('root', deps);
    expect(kids(root)).toEqual(['p']);
    expect(count).toBe(2);
    expect(countElements(byId('root'), deps)).toBe(2);
  });

  it('keeps an inline SVG and placeholders as single elements without children', () => {
    document.body.innerHTML =
      '<div id="root"><svg viewBox="0 0 4 4"><g><path d="M0 0"></path></g></svg><canvas></canvas><video><source src="a.mp4"></video><iframe src="https://example.org/"></iframe></div>';
    const { root, count } = capture('root');
    expect(childNodes(root).map((n) => [n.tag, n.kind, n.children.length])).toEqual([
      ['svg', 'svg', 0],
      ['canvas', 'placeholder', 0],
      ['video', 'placeholder', 0],
      ['iframe', 'placeholder', 0],
    ]);
    expect(count).toBe(7); // root, svg + its g and path, canvas, video, iframe
  });

  it('walks open shadow roots and shows slotted children in place of the slot', () => {
    document.body.innerHTML = '<x-card id="root"><span>light</span></x-card>';
    byId('root').attachShadow({ mode: 'open' }).innerHTML = '<div class="frame"><slot></slot></div><style>.frame{}</style>';
    const { root, count } = capture('root');
    expect(kids(root)).toEqual(['div']);
    expect(kids(childNodes(root)[0]!)).toEqual(['span']);
    expect(count).toBe(3);
  });

  it('shows slot fallback content when nothing is assigned', () => {
    document.body.innerHTML = '<x-empty id="root"></x-empty>';
    byId('root').attachShadow({ mode: 'open' }).innerHTML = '<slot><em>fallback</em></slot>';
    expect(kids(capture('root').root)).toEqual(['em']);
  });

  it('keeps whitespace only between inline content and marks inline elements', () => {
    document.body.innerHTML = `<nav id="root">
      <a data-style="display: inline">A</a> <a data-style="display: inline-block">B</a>
      <div>C</div>
    </nav>`;
    const { root } = capture('root');
    expect(kids(root)).toEqual(['a', '" "', 'a', 'div']);
    expect(childNodes(root).map((n) => n.inline)).toEqual([true, true, false]);
  });

  it('stops at the limit and reports a count just past it', () => {
    document.body.innerHTML = `<ul id="root">${'<li>x</li>'.repeat(20)}</ul>`;
    expect(captureTree(byId('root'), testDeps(), stub, 5)).toEqual({ ok: false, count: 6 });
    expect(countElements(byId('root'), testDeps(), 5)).toBe(6);
    expect(capture('root', testDeps(), stub, 21).count).toBe(21);
  });

  it('counts the elements inside an inline SVG against the limit', () => {
    document.body.innerHTML = '<div id="root"><svg id="s"></svg></div>';
    const NS = 'http://www.w3.org/2000/svg';
    const svg = byId('s');
    for (let i = 0; i < 5001; i += 1) svg.appendChild(document.createElementNS(NS, 'path'));
    const result = captureTree(byId('root'), testDeps(), stub);
    expect(result.ok).toBe(false);
    expect(result.count).toBeGreaterThan(5000);
    // A small SVG still counts its shapes, so the number is honest.
    expect(countElements(byId('root'), testDeps(), 6000)).toBe(5003);
  });

  it('never writes a bare SVG-namespace iframe, meta or embed placed in the page (round 2 A)', () => {
    document.body.innerHTML = '<div id="root"><p>ok</p></div>';
    const NS = 'http://www.w3.org/2000/svg';
    const attrs: Record<string, [string, string]> = {
      iframe: ['src', 'data:text/html,<script>alert(6)</script>'],
      meta: ['http-equiv', 'refresh'],
      embed: ['src', 'https://evil.example/x'],
    };
    for (const [tag, [k, v]] of Object.entries(attrs)) {
      const el = document.createElementNS(NS, tag);
      el.setAttribute(k, v);
      byId('root').appendChild(el);
    }
    const { root } = capture('root');
    const out = [renderHtmlTree(root), jsxTree(root)].join('\n');
    expect(out).not.toMatch(/<(iframe|meta|embed)|refresh|alert/i);
    expect(out).toContain('ok');
    // The same elements selected as the capture root become placeholders, not tags.
    for (const tag of Object.keys(attrs)) {
      const el = document.createElementNS(NS, tag);
      el.setAttribute('src', 'https://evil.example/x');
      byId('root').appendChild(el);
      el.id = `r-${tag}`;
      const rootNode = capture(`r-${tag}`).root;
      expect(rootNode.kind).toBe('placeholder');
      expect([renderHtmlTree(rootNode), jsxTree(rootNode)].join('\n')).not.toMatch(/<(iframe|meta|embed)/i);
    }
  });

  it('still captures a selected inner SVG shape as svg', () => {
    document.body.innerHTML = '<svg><path id="p" d="M0 0"></path></svg>';
    expect(capture('p').root.kind).toBe('svg');
  });

  it('tells describe the kind, whether it is the root, and whether it has children or text', () => {
    document.body.innerHTML = '<div id="root"><span></span><p>t</p><img src="/a.png"></div>';
    const describe = vi.fn<Describe>(() => ({ ...blank }));
    const { elements, root } = capture('root', testDeps(), describe);
    expect(describe.mock.calls.map(([el, input]) => [el.localName, input])).toEqual([
      ['span', { kind: 'element', isRoot: false, hasChildren: false, hasText: false }],
      ['p', { kind: 'element', isRoot: false, hasChildren: false, hasText: true }],
      ['img', { kind: 'img', isRoot: false, hasChildren: false, hasText: false }],
      ['div', { kind: 'element', isRoot: true, hasChildren: true, hasText: false }],
    ]);
    expect(elements.get(root)).toBe(byId('root'));
    expect(elements.size).toBe(4);
  });
});

import { afterEach, describe, expect, it } from 'vitest';
import { captureElement, capturePage } from './build';
import { walkNodes } from './classes';
import { testDeps } from './test-deps';
import type { CaptureNode } from './types';

const byId = (id: string) => document.getElementById(id)!;
const nodes = (root: CaptureNode, tag: string) => {
  const out: CaptureNode[] = [];
  walkNodes(root, (n) => n.tag === tag && out.push(n));
  return out;
};

afterEach(() => {
  document.body.innerHTML = '';
});

describe('captureElement', () => {
  it('captures a card with shared classes and tokens', () => {
    document.body.innerHTML = `
      <article id="card" data-style="display: flex; color: rgb(17, 24, 39); background-color: rgb(255, 255, 255)">
        <h3 data-style="color: rgb(17, 24, 39); font-family: Inter; font-weight: 600">Starter</h3>
        <ul data-style="padding-left: 0px">
          <li data-style="padding-top: 6px; color: rgb(29, 78, 216)">One</li>
          <li data-style="padding-top: 6px; color: rgb(29, 78, 216)">Two</li>
        </ul>
      </article>`;
    const deps = testDeps({ variableFor: (el, p) => (el.localName === 'li' && p === 'color' ? '--brand' : null) });
    const result = captureElement(byId('card'), deps);
    if (!result.ok) throw new Error('expected a capture');
    const { capture } = result;
    expect(capture.scope).toBe('element');
    expect(capture.rootTag).toBe('article');
    expect(capture.count).toBe(5);
    expect(capture.parts.map((p) => [p.name, p.count])).toEqual([['article', 5]]);
    expect(capture.classes.map((c) => [c.name, c.uses])).toEqual([
      ['c1', 1],
      ['c2', 1],
      ['c3', 1],
      ['c4', 2],
    ]);
    const [one, two] = nodes(capture.parts[0]!.root, 'li');
    expect(one?.className).toBe('c4');
    expect(two?.className).toBe('c4');
    expect(capture.tokens.colors.map((c) => [c.hex, c.uses, c.variable])).toEqual([
      ['#111827', 2, null],
      ['#1d4ed8', 2, '--brand'],
      ['#ffffff', 1, null],
    ]);
    expect(capture.tokens.fonts.map((f) => [f.family, f.weights])).toEqual([['Inter', ['600']]]);
    expect(capture.meta).toEqual(deps.meta);
  });

  it('refuses an element over 5,000 elements', () => {
    document.body.innerHTML = `<div id="big">${'<i></i>'.repeat(5001)}</div>`;
    expect(captureElement(byId('big'), testDeps())).toEqual({ ok: false, reason: 'too-large', count: 5001 });
  });

  it('captures the whole <svg> when a shape inside it is selected', () => {
    document.body.innerHTML = '<svg id="s" viewBox="0 0 2 2"><path id="p" d="M0 0"></path></svg>';
    const result = captureElement(byId('p'), testDeps());
    expect(result.ok && result.capture.rootTag).toBe('svg');
  });
});

describe('capturePage', () => {
  it('captures each section once, leaves the panel out and shares classes and tokens', () => {
    document.body.innerHTML = `
      <header data-style="position: sticky; background-color: rgb(255, 255, 255)"><a data-style="color: rgb(29, 78, 216)">Home</a></header>
      <main><div data-style="position: fixed" aria-label="Chat"><a data-style="color: rgb(29, 78, 216)">Help</a></div><h1 data-style="color: rgb(17, 24, 39)">Hello</h1></main>
      <div id="pl-host"><p>panel</p></div>`;
    const capture = capturePage(document, testDeps({ isExcluded: (el) => el.id === 'pl-host' }));
    expect(capture.scope).toBe('page');
    expect(capture.rootTag).toBe('page');
    expect(capture.parts.map((p) => [p.name, p.count])).toEqual([
      ['Header', 2],
      ['Main', 2],
      ['Chat', 2],
    ]);
    expect(capture.count).toBe(6);
    expect(capture.classes.map((c) => [c.name, c.part])).toEqual([
      ['c1', 0],
      ['c2', 0],
      ['c3', 1],
      ['c4', 2],
    ]);
    expect(capture.tokens.colors.filter((c) => c.hex === '#1d4ed8')).toHaveLength(1);
  });
});

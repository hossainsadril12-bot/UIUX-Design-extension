import { afterEach, describe, expect, it } from 'vitest';
import { findSections, fitSections, sectionName, uniqueNames, withPinnedExcluded } from './sections';
import { testDeps } from './test-deps';

const byId = (id: string) => document.getElementById(id)!;
const page = `
<div id="app">
  <div id="wrap">
    <header id="top" data-style="position: sticky"><h1>Brand</h1></header>
    <div id="hero"><h2>  Big
      idea </h2><p>x</p><button id="chat" data-style="position: fixed">Chat</button></div>
    <div id="labelled" aria-label="Partners"><p>logos</p></div>
    <div id="plain"><p>a</p></div>
    <script></script>
    <div id="gone" data-style="display: none"><p>x</p></div>
    <footer id="foot"><p>c</p></footer>
  </div>
</div>
<div id="pl-host"><p>panel</p></div>`;
const deps = testDeps({ isExcluded: (el) => el.id === 'pl-host' });

afterEach(() => {
  document.body.innerHTML = '';
});

describe('findSections', () => {
  it('descends through single-child wrappers and lists pinned elements after their section', () => {
    document.body.innerHTML = page;
    expect(findSections(document, deps).map((s) => s.id)).toEqual(['top', 'hero', 'chat', 'labelled', 'plain', 'foot']);
  });

  it('stops at a lone element that has no children', () => {
    document.body.innerHTML = '<div id="w"><img id="pic" src="/a.png"></div>';
    expect(findSections(document, deps).map((s) => s.id)).toEqual(['pic']);
  });
});

describe('fitSections', () => {
  it('names sections by landmark, heading, aria-label, then position', () => {
    document.body.innerHTML = page;
    const roots = findSections(document, deps);
    expect(fitSections(roots, deps, new Set(roots)).map((s) => s.name)).toEqual([
      'Header',
      'Big idea',
      'Section 3',
      'Partners',
      'Section 5',
      'Footer',
    ]);
  });

  it('splits a section over the limit into its children, repeatedly', () => {
    document.body.innerHTML = page;
    expect(fitSections([byId('hero')], deps, new Set(), 3).map((s) => [s.root.localName, s.name])).toEqual([
      ['h2', 'Big idea part 1'],
      ['p', 'Big idea part 2'],
      ['button', 'Big idea part 3'],
    ]);
  });

  it('does not count pinned elements inside a section', () => {
    document.body.innerHTML = page;
    const pinned = new Set([byId('hero'), byId('chat')]);
    expect(fitSections([byId('hero')], deps, pinned, 3).map((s) => s.name)).toEqual(['Big idea']);
  });
});

describe('naming helpers', () => {
  it('sectionName shortens long headings', () => {
    document.body.innerHTML = `<div id="d"><h3>${'word '.repeat(12)}</h3></div>`;
    expect(sectionName(byId('d'), 'Section 1')).toBe(`${'word '.repeat(8).trim()}…`);
  });

  it('uniqueNames numbers repeats', () => {
    expect(uniqueNames(['Section', 'Section', 'Header', 'Section'])).toEqual(['Section', 'Section 2', 'Header', 'Section 3']);
  });

  it('withPinnedExcluded hides other sections but never the root itself', () => {
    document.body.innerHTML = page;
    const pinned = new Set([byId('hero'), byId('chat')]);
    const partDeps = withPinnedExcluded(deps, byId('hero'), pinned);
    expect(partDeps.isExcluded(byId('chat'))).toBe(true);
    expect(partDeps.isExcluded(byId('hero'))).toBe(false);
    expect(partDeps.isExcluded(byId('pl-host'))).toBe(true);
  });
});

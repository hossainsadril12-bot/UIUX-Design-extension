import { describe, expect, it, vi } from 'vitest';
import { listTargets, runScan } from './walk';
import type { ScanDeps } from './types';

const page = (html: string) => {
  document.body.innerHTML = html;
  return document;
};

// Style stub: reads data-style="prop:value;prop:value" from the element.
const deps = (overrides: Partial<ScanDeps> = {}): ScanDeps => ({
  style: (el) => {
    const map = new Map<string, string>([['visibility', 'visible'], ['opacity', '1'], ['display', 'block']]);
    for (const part of (el.getAttribute('data-style') ?? '').split(';')) {
      const [k, v] = part.split(':');
      if (k && v) map.set(k.trim(), v.trim());
    }
    return { getPropertyValue: (p) => map.get(p) ?? '' };
  },
  size: () => ({ width: 10, height: 10 }),
  renderedFamily: (s) => s,
  skip: () => false,
  ...overrides,
});
const now = { chunkSize: 2, yieldToPage: () => Promise.resolve() };

describe('listTargets', () => {
  it('lists elements in order, entering open shadow roots and skipping tags and skipped hosts', () => {
    const doc = page('<div id="a"><span id="b"></span></div><script></script><div id="host"></div><div id="mine"><p id="hidden-in-mine"></p></div>');
    const host = doc.getElementById('host')!;
    host.attachShadow({ mode: 'open' }).innerHTML = '<i id="s"></i>';
    const ids = listTargets(doc.body, (el) => el.id === 'mine').map((e) => e.id);
    expect(ids).toEqual(['a', 'b', 'host', 's']);
  });
});

describe('runScan', () => {
  it('collects entries, skipping display:none subtrees but walking children of invisible parents', async () => {
    const doc = page(
      '<p id="p" data-style="color:rgb(1, 2, 3)">x</p>' +
        '<div id="none" data-style="display:none"><p data-style="color:rgb(9, 9, 9)">y</p></div>' +
        '<div id="inv" data-style="visibility:hidden"><p id="child" data-style="color:rgb(4, 5, 6)">z</p></div>',
    );
    const result = await runScan(doc, deps(), now);
    expect(result.entries.map((e) => e.element.id)).toEqual(['p', 'child']);
    expect(result.total).toBe(5);
    expect(result.done).toBe(5);
    expect(result.cancelled).toBe(false);
  });

  it('reports progress per chunk and yields between chunks', async () => {
    const doc = page('<p>a</p><p>b</p><p>c</p><p>d</p><p>e</p>');
    const progress = vi.fn();
    const yieldToPage = vi.fn(() => Promise.resolve());
    await runScan(doc, deps(), { chunkSize: 2, onProgress: progress, yieldToPage });
    expect(progress.mock.calls.map((c) => c[0])).toEqual([
      { done: 0, total: 5 },
      { done: 2, total: 5 },
      { done: 4, total: 5 },
      { done: 5, total: 5 },
    ]);
    expect(yieldToPage).toHaveBeenCalledTimes(2);
  });

  it('stops after the current chunk when cancelled', async () => {
    const doc = page('<p>a</p><p>b</p><p>c</p><p>d</p><p>e</p>');
    let cancelled = false;
    const result = await runScan(doc, deps(), {
      chunkSize: 2,
      yieldToPage: () => Promise.resolve(),
      onProgress: (p) => {
        if (p.done === 2) cancelled = true;
      },
      isCancelled: () => cancelled,
    });
    expect(result.cancelled).toBe(true);
    expect(result.done).toBe(2);
    expect(result.entries).toHaveLength(2);
  });

  it('never reads the extension host or its subtree', async () => {
    const doc = page('<div id="pixel-lens-host"><p>inside</p></div><p id="out">x</p>');
    const style = vi.fn(deps().style);
    await runScan(doc, deps({ style, skip: (el) => el.id === 'pixel-lens-host' }), now);
    const read = style.mock.calls
      .map((c) => c[0] as Element)
      .filter((el) => el !== doc.documentElement && el !== doc.body)
      .map((el) => el.id || el.textContent);
    expect(read).toEqual(['out']);
  });

  it('keeps the page background from html and body, but only their colours', async () => {
    const doc = page('<p id="p" data-style="color:rgb(1, 2, 3)">x</p>');
    doc.body.setAttribute('data-style', 'background-color:rgb(255, 255, 255);margin-top:8px;border-top-left-radius:4px');
    doc.documentElement.setAttribute('data-style', 'background-color:rgb(250, 250, 250)');
    try {
      const result = await runScan(doc, deps(), now);
      expect(result.entries.map((e) => e.element)).toEqual([doc.documentElement, doc.body, doc.getElementById('p')]);
      const bodyValues = result.entries[1]!.values;
      expect(bodyValues.colors).toEqual([{ role: 'background', color: { r: 255, g: 255, b: 255, a: 1 } }]);
      expect(bodyValues.spacing).toEqual([]);
      expect(bodyValues.radius).toEqual([]);
      expect(bodyValues.text).toBeNull();
      expect(result.total).toBe(1);
    } finally {
      doc.body.removeAttribute('data-style');
      doc.documentElement.removeAttribute('data-style');
    }
  });
});

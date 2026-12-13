import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runCapture } from './run';

const frames = () => Array.from(document.documentElement.children).filter((c) => c.localName === 'iframe');

beforeEach(() => {
  Object.defineProperty(document, 'fonts', { value: { forEach: () => {} }, configurable: true });
});

afterEach(() => {
  document.body.innerHTML = '';
});

describe('runCapture', () => {
  it('captures the selected element and leaves no frame behind', async () => {
    document.body.innerHTML = '<article id="card"><h3>Title</h3></article>';
    const result = await runCapture({ scope: 'element', element: document.getElementById('card')! }, null);
    if (!result.ok) throw new Error('expected a capture');
    expect(result.capture.parts[0]?.root.tag).toBe('article');
    expect(result.capture.count).toBe(2);
    expect(frames()).toHaveLength(0);
  });

  it('captures the whole page without the panel host', async () => {
    document.body.innerHTML = '<header><p>a</p></header><footer><p>b</p></footer><div id="host"><p>panel</p></div>';
    const result = await runCapture({ scope: 'page', doc: document }, document.getElementById('host'));
    if (!result.ok) throw new Error('expected a capture');
    expect(result.capture.parts.map((p) => p.name)).toEqual(['Header', 'Footer']);
    expect(frames()).toHaveLength(0);
  });
});

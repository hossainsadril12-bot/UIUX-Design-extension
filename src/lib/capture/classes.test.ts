import { describe, expect, it } from 'vitest';
import { assignStyleClasses, walkNodes } from './classes';
import { el, makeNode, txt } from './test-fixtures';

describe('assignStyleClasses', () => {
  it('gives identical style sets one class, numbered in first-use order', () => {
    const li = () => makeNode({ tag: 'li', styles: { 'padding-top': '6px' }, children: [txt('x')] });
    const a = li();
    const b = li();
    const plain = makeNode({ tag: 'span' });
    const root = makeNode({ tag: 'ul', styles: { 'margin-top': '0px' }, children: [el(a), el(plain), el(b)] });
    const classes = assignStyleClasses([root]);
    expect(classes.map((c) => [c.name, c.uses, c.part])).toEqual([
      ['c1', 1, 0],
      ['c2', 2, 0],
    ]);
    expect([root.className, a.className, b.className, plain.className]).toEqual(['c1', 'c2', 'c2', '']);
    expect(classes[1]?.styles).toEqual({ 'padding-top': '6px' });
  });

  it('keeps elements apart when their pseudo-elements or states differ', () => {
    const styles = { 'padding-top': '6px' };
    const one = makeNode({ tag: 'a', styles });
    const two = makeNode({ tag: 'a', styles, pseudo: [{ kind: 'before', content: '"→"', styles: {} }] });
    const three = makeNode({ tag: 'a', styles, states: { hover: { color: 'red' } } });
    assignStyleClasses([makeNode({ tag: 'div', children: [el(one), el(two), el(three)] })]);
    expect([one.className, two.className, three.className]).toEqual(['c1', 'c2', 'c3']);
  });

  it('shares numbering across parts and records the part that uses each class first', () => {
    const link = () => makeNode({ tag: 'a', styles: { color: 'rgb(29, 78, 216)' } });
    const header = makeNode({ tag: 'header', styles: { position: 'sticky' }, children: [el(link())] });
    const main = makeNode({ tag: 'main', styles: { 'padding-top': '48px' }, children: [el(link())] });
    expect(assignStyleClasses([header, main]).map((c) => [c.name, c.part, c.uses])).toEqual([
      ['c1', 0, 1],
      ['c2', 0, 2],
      ['c3', 1, 1],
    ]);
  });
});

describe('walkNodes', () => {
  it('visits depth-first in document order and skips text', () => {
    const tree = makeNode({
      tag: 'div',
      children: [el(makeNode({ tag: 'p', children: [txt('a'), el(makeNode({ tag: 'b' }))] })), el(makeNode({ tag: 'i' }))],
    });
    const seen: string[] = [];
    walkNodes(tree, (n) => seen.push(n.tag));
    expect(seen).toEqual(['div', 'p', 'b', 'i']);
  });
});

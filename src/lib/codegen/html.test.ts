import { describe, expect, it } from 'vitest';
import { el, makeNode, sampleCapture, samplePageCapture, txt } from '../capture/test-fixtures';
import { renderHtmlBody, renderHtmlDocument, renderHtmlTree } from './html';

const CARD = [
  '<div class="c1">',
  '  <h3 class="c2">Starter plan</h3>',
  '  <p class="c3">Use {props} &amp; &lt;tags&gt;</p>',
  '  <ul class="c4">',
  '    <li class="c5">One</li>',
  '    <li class="c5">Two</li>',
  '  </ul>',
  '  <svg class="c6" viewBox="0 0 24 24" stroke-width="2">',
  '    <path d="M4 12h16" stroke-linecap="round" />',
  '  </svg>',
  '  <img class="c7" alt="Preview" src="https://example.com/a.png">',
  '  <div class="c8" data-placeholder="canvas"><!-- canvas placeholder, 300×150 px --></div>',
  '  <a class="c9" href="https://example.com/buy">Buy</a>',
  '</div>',
].join('\n');

describe('renderHtmlTree', () => {
  it('writes the captured tree with class names, kept attributes, SVG and placeholders', () => {
    expect(renderHtmlTree(sampleCapture().parts[0]!.root)).toBe(CARD);
  });

  it('keeps inline content on one line so spacing stays exact', () => {
    const p = makeNode({
      tag: 'p',
      className: 'c1',
      children: [txt('Hi '), el(makeNode({ tag: 'b', inline: true, children: [txt('there')] })), txt(' now')],
    });
    expect(renderHtmlTree(p)).toBe('<p class="c1">Hi <b>there</b> now</p>');
  });

  it('adds geometry notes and SVG references for the prompt', () => {
    const p = makeNode({ tag: 'p', className: 'c1', children: [txt('Hi')], geometry: { x: 1.5, y: 2, width: 100, height: 20 } });
    expect(renderHtmlTree(p, { annotate: true })).toBe('<p class="c1">Hi</p> <!-- 100×20 @ 1.5,2 -->');
    expect(renderHtmlTree(sampleCapture().parts[0]!.root, { svgLabel: () => 'SVG 1, see Assets' })).toContain(
      '  <svg class="c6"><!-- SVG 1, see Assets --></svg>',
    );
  });
});

describe('renderHtmlDocument', () => {
  it('writes one file with font links, a style block and the tree', () => {
    const doc = renderHtmlDocument(sampleCapture());
    expect(doc.startsWith('<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="utf-8">')).toBe(true);
    expect(doc).toContain('  <title>div component</title>');
    expect(doc).toContain(
      '  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600&amp;display=swap">',
    );
    expect(doc).toContain('<style>\nbody {\n  margin: 0;\n}\n\n.c1 {');
    expect(doc).toContain('.c9:hover {');
    expect(doc).toContain(`<body>\n${CARD}\n</body>\n</html>\n`);
  });

  it('marks each section of a whole page and sets the page background', () => {
    const page = samplePageCapture();
    expect(renderHtmlBody(page)).toBe(
      [
        '<!-- Section: Header -->',
        '<header class="c1">',
        '  <a class="c2" href="https://example.com/">Home</a>',
        '</header>',
        '',
        '<!-- Section: Hero: Big idea -->',
        '<section class="c3">',
        '  <h1 class="c4">Hello</h1>',
        '  <a class="c2" href="https://example.com/">Home</a>',
        '</section>',
      ].join('\n'),
    );
    expect(renderHtmlDocument(page)).toContain('body {\n  margin: 0;\n  background-color: #f9fafb;\n}');
  });

  it('cannot be broken out of by captured values', () => {
    const capture = sampleCapture();
    capture.classes[8] = {
      ...capture.classes[8]!,
      pseudo: [{ kind: 'after', content: '"</style><script>alert(1)</script>"', styles: {} }],
    };
    capture.scope = 'page';
    capture.parts[0] = { ...capture.parts[0]!, name: 'Evil --><script>alert(1)</script>' };
    const doc = renderHtmlDocument(capture);
    expect(doc).not.toContain('</style><script>');
    expect(doc).not.toContain('--><script>');
    expect(doc.match(/<\/style>/g)).toHaveLength(1);
  });
});

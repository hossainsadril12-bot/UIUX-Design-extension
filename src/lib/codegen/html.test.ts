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

describe('renderHtmlTree escaping', () => {
  it('escapes double quotes in attribute values', () => {
    const img = makeNode({ tag: 'img', attrs: [['alt', 'x" onerror="alert(1)']] });
    const out = renderHtmlTree(img);
    expect(out).toContain('alt="x&quot; onerror=&quot;alert(1)"');
    expect(out).not.toContain('" onerror="');
  });

  it('strips comment terminators from the SVG label', () => {
    const root = sampleCapture().parts[0]!.root;
    const out = renderHtmlTree(root, { svgLabel: () => 'x --><script>' });
    expect(out).not.toContain('--><script>');
    expect(out).not.toContain('<script>');
  });

  it('escapes text children of an SVG', () => {
    const svg = makeNode({
      tag: 'svg',
      kind: 'svg',
      svg: { tag: 'svg', attrs: [], children: [{ tag: 'text', attrs: [], children: ['</svg><script>'] }] },
    });
    const out = renderHtmlTree(svg);
    expect(out).toContain('&lt;/svg&gt;&lt;script&gt;');
    expect(out).not.toContain('<script>');
  });

  it('drops attributes whose names could break out of the tag', () => {
    const svg = makeNode({
      tag: 'svg',
      kind: 'svg',
      svg: {
        tag: 'svg',
        attrs: [['viewBox', '0 0 1 1'], ['a"onload="x', '1'], ['<b', '1'], ['', '1']],
        children: [],
      },
    });
    expect(renderHtmlTree(svg)).toBe('<svg viewBox="0 0 1 1" />');
    const div = makeNode({ tag: 'div', attrs: [['x y', '1'], ['data-ok', '1']] });
    expect(renderHtmlTree(div)).toBe('<div data-ok="1"></div>');
  });

  it('keeps a placeholder comment safe when the tag is hostile', () => {
    const node = makeNode({ tag: 'x--><script>', kind: 'placeholder' });
    expect(renderHtmlTree(node)).not.toContain('--><script>');
  });
});

describe('name rules (defence in depth)', () => {
  it('drops SVG children and HTML elements whose tag name is not well formed', () => {
    const svg = makeNode({
      tag: 'svg',
      kind: 'svg',
      svg: {
        tag: 'svg',
        attrs: [],
        children: [
          { tag: 'g onload=alert(1) x', attrs: [], children: [{ tag: 'path', attrs: [], children: [] }] },
          { tag: 'path', attrs: [], children: [] },
        ],
      },
    });
    expect(renderHtmlTree(svg)).toBe('<svg>\n  <!-- removed: unsupported element -->\n  <path />\n</svg>');
    const div = makeNode({ tag: 'div', children: [el(makeNode({ tag: 'p onclick=x' })), el(makeNode({ tag: 'span' }))] });
    expect(renderHtmlTree(div)).toBe('<div>\n  <!-- removed: unsupported element -->\n  <span></span>\n</div>');
    expect(renderHtmlTree(div)).not.toContain('onclick');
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

  it('closes no style block on an upper-case end tag either', () => {
    const capture = sampleCapture();
    capture.classes[8] = {
      ...capture.classes[8]!,
      pseudo: [{ kind: 'after', content: '"</STYLE><script>alert(1)</script>"', styles: {} }],
    };
    const doc = renderHtmlDocument(capture);
    expect(doc).not.toMatch(/<\/style><script>/i);
    expect(doc.match(/<\/style>/gi)).toHaveLength(1);
  });
});

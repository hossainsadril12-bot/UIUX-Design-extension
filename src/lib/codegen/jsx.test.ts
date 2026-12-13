import { describe, expect, it } from 'vitest';
import { el, makeNode, sampleCapture, samplePageCapture, txt } from '../capture/test-fixtures';
import { renderCssModule } from './css-module';
import { componentName, jsxAttrName, jsxAttrValue, jsxText, jsxTree, renderJsx } from './jsx';

describe('JSX conversion rules', () => {
  it('maps HTML and SVG attribute names', () => {
    expect(jsxAttrName('class', false)).toBe('className');
    expect(jsxAttrName('for', false)).toBe('htmlFor');
    expect(jsxAttrName('aria-label', false)).toBe('aria-label');
    expect(jsxAttrName('href', false)).toBe('href');
    expect(jsxAttrName('stroke-width', true)).toBe('strokeWidth');
    expect(jsxAttrName('fill-rule', true)).toBe('fillRule');
    expect(jsxAttrName('viewBox', true)).toBe('viewBox');
    expect(jsxAttrName('data-name', true)).toBe('data-name');
    expect(jsxAttrName('xlink:href', true)).toBe('xlinkHref');
    expect(jsxAttrName('xml:space', true)).toBe('xmlSpace');
    expect(jsxAttrName('inkscape:label', true)).toBeNull();
  });

  it('escapes text and attribute values that JSX would misread', () => {
    expect(jsxText('Buy now')).toBe('Buy now');
    expect(jsxText('Use {props}')).toBe('{"Use {props}"}');
    expect(jsxText('a < b')).toBe('{"a < b"}');
    expect(jsxText('Hi ')).toBe('{"Hi "}');
    expect(jsxText(' ')).toBe('{" "}');
    expect(jsxAttrValue('Preview')).toBe('"Preview"');
    expect(jsxAttrValue('https://example.com/?a=1&b=2')).toBe('{"https://example.com/?a=1&b=2"}');
    expect(jsxAttrValue('Say "hi"')).toBe('{"Say \\"hi\\""}');
  });

  it('names components in PascalCase, uniquely', () => {
    const taken = new Set<string>();
    expect(componentName('Hero: Big idea', taken)).toBe('HeroBigIdea');
    expect(componentName('header', taken)).toBe('Header');
    expect(componentName('Header', taken)).toBe('Header2');
    expect(componentName('3 plans', taken)).toBe('Section3Plans');
    expect(componentName('Page', taken)).toBe('PageSection');
    expect(componentName('★', taken)).toBe('Section');
  });

  it('keeps inline content on one line', () => {
    const p = makeNode({
      tag: 'p',
      className: 'c1',
      children: [txt('Hi '), el(makeNode({ tag: 'b', inline: true, children: [txt('there')] })), txt(' now')],
    });
    expect(jsxTree(p)).toBe('<p className={styles.c1}>{"Hi "}<b>there</b>{" now"}</p>');
  });

  it('never writes a malformed attribute name', () => {
    const hostile = makeNode({
      tag: 'div',
      attrs: [
        ['x"><script>alert(1)</script>', 'v'],
        ['a b', 'v'],
        ['ok-name', 'fine'],
      ],
    });
    const out = jsxTree(hostile);
    expect(out).toBe('<div ok-name="fine" />');
    expect(out).not.toContain('script');
  });
});

describe('renderJsx', () => {
  it('writes one Component for an element capture', () => {
    expect(renderJsx(sampleCapture())).toBe(
      [
        "import styles from './Component.module.css';",
        '',
        'export default function Component() {',
        '  return (',
        '    <div className={styles.c1}>',
        '      <h3 className={styles.c2}>Starter plan</h3>',
        '      <p className={styles.c3}>{"Use {props} & <tags>"}</p>',
        '      <ul className={styles.c4}>',
        '        <li className={styles.c5}>One</li>',
        '        <li className={styles.c5}>Two</li>',
        '      </ul>',
        '      <svg className={styles.c6} viewBox="0 0 24 24" strokeWidth="2">',
        '        <path d="M4 12h16" strokeLinecap="round" />',
        '      </svg>',
        '      <img className={styles.c7} alt="Preview" src="https://example.com/a.png" />',
        '      <div className={styles.c8} data-placeholder="canvas">{/* canvas placeholder, 300×150 px */}</div>',
        '      <a className={styles.c9} href="https://example.com/buy">Buy</a>',
        '    </div>',
        '  );',
        '}',
        '',
      ].join('\n'),
    );
  });

  it('writes one component per section and a Page that renders them in order', () => {
    expect(renderJsx(samplePageCapture())).toBe(
      [
        "import styles from './Component.module.css';",
        '',
        'export function Header() {',
        '  return (',
        '    <header className={styles.c1}>',
        '      <a className={styles.c2} href="https://example.com/">Home</a>',
        '    </header>',
        '  );',
        '}',
        '',
        'export function HeroBigIdea() {',
        '  return (',
        '    <section className={styles.c3}>',
        '      <h1 className={styles.c4}>Hello</h1>',
        '      <a className={styles.c2} href="https://example.com/">Home</a>',
        '    </section>',
        '  );',
        '}',
        '',
        'export default function Page() {',
        '  return (',
        '    <>',
        '      <Header />',
        '      <HeroBigIdea />',
        '    </>',
        '  );',
        '}',
        '',
      ].join('\n'),
    );
  });
});

describe('renderCssModule', () => {
  it('lists Google fonts in a comment at the top, then the rules', () => {
    const css = renderCssModule(sampleCapture());
    expect(
      css.startsWith(
        "/*\n  Google fonts used here. Add these lines to your global CSS:\n  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600&display=swap');\n*/\n\n.c1 {",
      ),
    ).toBe(true);
    expect(css).toContain('.c9:hover {');
    expect(css.endsWith('}\n')).toBe(true);
  });

  it('has no comment when there is no Google font', () => {
    const capture = sampleCapture();
    capture.tokens.fonts = [];
    expect(renderCssModule(capture).startsWith('.c1 {')).toBe(true);
  });
});
